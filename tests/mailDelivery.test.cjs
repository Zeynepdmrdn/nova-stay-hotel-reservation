"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {createMailService} = require("../server/services/mailDelivery");
function setup(overrides = {}, opts = {}) {
  const env = {
    NOVA_MAIL_MODE:"smtp", NOVA_SMTP_USER:"sender@example.com",
    NOVA_SMTP_PASS:"abcdefghijklmnop", NOVA_MAIL_ALLOWED_TO:"receiver@example.com",
    ...overrides
  };
  const messages = [], configs = [], logs = [];
  let testAccountCalls=0;
  const mailer = {
    createTransport(config) { configs.push(config); return {
      verify: async () => true,
      sendMail: async (message) => {
        messages.push(message);
        if (opts.fail) throw new Error("PRIVATE SMTP error");
        return opts.reject ? {accepted:[],rejected:[message.to[0].address]} : {accepted:[message.to[0].address],rejected:[]};
      }
    }; },
    createTestAccount: async () => { testAccountCalls++; return {
      smtp:{host:"ethereal.example",port:587,secure:false},user:"test",pass:"test"
    }; },
    getTestMessageUrl:()=> "https://example.invalid/preview"
  };
  return {env,messages,configs,logs, getTestCalls:()=>testAccountCalls,
    service:createMailService(env,()=>mailer,{log:(...a)=>logs.push(a.join(" "))})};
}
const msg={to:"receiver@example.com",subject:"Test",text:"PRIVATE CODE 123456"};
test("real SMTP uses TLS, one approved recipient, no Ethereal fallback and no secrets in logs",async()=>{
  const x=setup(); await x.service.verifySmtp();
  assert.equal(await x.service.deliverMail(msg),"smtp");
  assert.equal(x.configs[0].host,"smtp.gmail.com");
  assert.equal(x.configs[0].port,465); assert.equal(x.configs[0].secure,true);
  assert.equal(x.configs[0].tls.rejectUnauthorized,true);
  assert.equal(x.getTestCalls(),0); assert.equal(x.messages.length,1);
  assert.equal(x.messages[0].from.address,"sender@example.com");
  assert.deepEqual(x.messages[0].to,[{address:msg.to}]);
  assert.doesNotMatch(x.logs.join(" "),/123456|receiver@example|abcdefghijklmnop|preview/);
});
test("unapproved or malformed recipient cannot trigger real delivery",async()=>{
  const x=setup();
  await assert.rejects(x.service.deliverMail({...msg,to:"other@example.com"}),/izin listesinde/);
  await assert.rejects(x.service.deliverMail({...msg,to:"receiver@example.com,other@example.com"}),/Gecersiz/);
  assert.equal(x.messages.length,0);
});
test("SMTP failure and rejection propagate without test fallback",async()=>{
  const bad=setup({}, {fail:true});
  await assert.rejects(bad.service.deliverMail(msg),/islemi tamamlayamadi/);
  assert.equal(bad.getTestCalls(),0);
  const rejected=setup({}, {reject:true});
  await assert.rejects(rejected.service.deliverMail(msg),/alici/);
});
test("missing app password fails closed",async()=>{
  const x=setup({NOVA_SMTP_PASS:""}); await assert.rejects(x.service.deliverMail(msg),/uygulama sifresi/);
  assert.equal(x.messages.length,0);
});
test("production does not enable local demo delivery",async()=>{
  const x=setup({NODE_ENV:"production"}); assert.equal(x.service.getMailMode(),"off");
  await assert.rejects(x.service.deliverMail(msg),/kapali/); assert.equal(x.messages.length,0);
});
test("test mode still works and is labelled distinctly",async()=>{
  const x=setup({NOVA_MAIL_MODE:"ethereal"});
  assert.equal(await x.service.deliverMail(msg),"ethereal");
  assert.equal(x.getTestCalls(),1); assert.match(x.logs[0],/TEST.*preview/);
});
test("local live SMTP send rate is bounded",async()=>{
  const x=setup(); for(let n=0;n<30;n++)await x.service.deliverMail(msg);
  await assert.rejects(x.service.deliverMail(msg),/limit/); assert.equal(x.messages.length,30);
});
