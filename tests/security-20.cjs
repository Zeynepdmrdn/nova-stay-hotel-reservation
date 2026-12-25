'use strict';
// Read-only NOVA STAY security smoke suite. No persistent data writes.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||process.cwd());
const base=(process.env.NOVA_TEST_URL||'http://127.0.0.1:3001').replace(/\/$/,'');
const at=p=>path.join(root,p),read=p=>fs.readFileSync(at(p),'utf8');
let db,passed=0,failed=0;const results=[];
function assert(ok,msg='Kosul saglanmadi'){if(!ok)throw new Error(msg)}
async function check(label,fn){const id=results.length+1;try{await fn();passed++;results.push({id,label,status:'PASS'});console.log(`PASS ${String(id).padStart(2,'0')} | ${label}`)}catch(e){failed++;results.push({id,label,status:'FAIL',detail:String(e.message||e).slice(0,250)});console.log(`FAIL ${String(id).padStart(2,'0')} | ${label} | ${results.at(-1).detail}`)}}
async function request(method,url,{json,token,headers={}}={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);try{const h={...headers};if(json!==undefined)h['content-type']='application/json';if(token!==undefined)h.authorization=`Bearer ${token}`;return await fetch(base+url,{method,headers:h,body:json===undefined?undefined:JSON.stringify(json),signal:controller.signal,redirect:'manual'})}finally{clearTimeout(timer)}}
async function status(label,method,url,code,opts){await check(label,async()=>{const r=await request(method,url,opts);assert(r.status===code,`HTTP ${r.status}; beklenen ${code}`)})}
async function query(sql){assert(db,'DB baglantisi yok');return db.query(sql)}
(async()=>{
 console.log('NOVA STAY | 20 GUVENLIK KONTROLU | VERI DEGISTIRMEZ\n');
 // Authorization tests, six.
 await status('Oturumsuz /auth/me reddi','GET','/api/auth/me',401);
 await status('Sahte JWT ile /auth/me reddi','GET','/api/auth/me',401,{token:'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.imza-degil'});
 await status('Oturumsuz musterinin rezervasyonlari reddi','GET','/api/customer/reservations',401);
 await status('Oturumsuz admin rezervasyon listesi reddi','GET','/api/admin/reservations',401);
 await status('Oturumsuz admin ozet reddi','GET','/api/admin/summary',401);
 await status('Oturumsuz rezervasyon iptali reddi','PATCH','/api/customer/reservations/1/cancel',401);
 // Invalid requests; none can pass the validation into a write path.
 await status('Bos giris verisi reddi','POST','/api/auth/login',400,{json:{}});
 await status('Gecersiz e-posta ile giris reddi','POST','/api/auth/login',400,{json:{email:'not-an-email',password:'fake-password'}});
 await status('Gecersiz uyelik formu reddi','POST','/api/auth/register',400,{json:{fullName:'a',email:'broken',password:'x'}});
 await status('Etkinlestirme: kisa token reddi','GET','/api/account-activation/inspect/invalid',400);
 await status('Etkinlestirme: rastgele token reddi','GET','/api/account-activation/inspect/'+('f'.repeat(64)),400);
 await status('Etkinlestirme: bos POST reddi','POST','/api/account-activation/complete',400,{json:{}});
 await status('Etkinlestirme: kisa sifre reddi','POST','/api/account-activation/complete',400,{json:{token:'f'.repeat(64),password:'123'}});
 // Source checks for key policies (presence is not proof of execution).
 await check('Admin router her istekte rol denetliyor',()=>assert(/router\.use\(\s*requireAuth\s*,\s*requireRole\(\s*["']admin["']\s*\)\s*\)/.test(read('server/routes/admin.js')),'Admin rol middleware bulunamadi'));
 await check('Musteri liste sorgusunda user_id kosulu',()=>assert(/WHERE\s+b\.user_id\s*=\s*\$1/.test(read('server/routes/customerReservations.js')),'Liste sahiplik kosulu bulunamadi'));
 await check('Hesap etkinlestirme tek kullanim kosulu',()=>{const t=read('server/services/accountActivation.js');assert(/consumed_at/.test(t)&&/expires_at/.test(t)&&/attempts\s*>=\s*5/.test(t),'Token kilidi veya son kullanim kontrolu yok')});
 await check('Login rate limit tanimli',()=>assert(/\/api\/auth\/login["']\s*,\s*rateLimit\s*\(/.test(read('server/index.js')),'Login rate limit bulunamadi'));
 // Read-only database constraints.
 try{db=require(at('server/db.js'))}catch(e){console.log('DB modulu:',e.message)}
 await check('DB e-posta benzersizlik indeksi',async()=>{const r=await query("SELECT indisunique AS u FROM pg_index WHERE indexrelid=to_regclass('public.users_email_unique_normalized')");assert(r.rowCount===1&&r.rows[0].u,'Unique index eksik')});
 await check('DB etkinlestirme token hash benzersizligi',async()=>{const r=await query("SELECT COUNT(*)::int AS n FROM (SELECT token_hash FROM booking_account_invitations GROUP BY token_hash HAVING COUNT(*)>1) t");assert(r.rows[0].n===0,'Tekrarlanan token hash var')});
 await check('DB rezervasyon sahipligi referans butunlugu',async()=>{const r=await query('SELECT COUNT(*)::int AS n FROM reservations r LEFT JOIN users u ON r.user_id=u.id WHERE r.user_id IS NOT NULL AND u.id IS NULL');assert(r.rows[0].n===0,'Gecersiz kullanici referansi var')});
 if(db&&typeof db.end==='function')await db.end().catch(()=>{});
 const report={createdAt:new Date().toISOString(),suite:'NOVA STAY Security 20',readOnly:true,total:results.length,passed,failed,results};
 const filename=require('node:path').join(require('node:os').tmpdir(), 'NOVA_STAY_SECURITY_20_REPORT.json');
 try{fs.writeFileSync(filename,JSON.stringify(report,null,2));console.log(`\nRAPOR: ${filename}`)}catch(e){console.log('Rapor yazma hatasi:',e.message)}
 console.log(`SONUC: ${passed}/${results.length} PASS | ${failed} FAIL`);
 console.log('NOT: Bunlar non-destructive smoke testleridir; baska kullanicinin hesabiyla dinamik IDOR, expired token ve race-condition testleri ayri izole ortam gerektirir.');
 process.exitCode=failed?1:0;
})().catch(e=>{console.error(e);process.exitCode=1});
