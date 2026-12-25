'use strict';
// Read-only checks for NOVA STAY. Run from project root: node NOVA_STAY_SECURITY_FINAL_AUDIT.cjs
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = process.cwd();
const results = [];
function add(name, status, detail) { results.push({name,status,detail}); console.log(`${status.padEnd(5)} | ${name}${detail ? ' | '+detail : ''}`); }
function src(p) { try{return fs.readFileSync(path.join(root,p),'utf8')}catch{return null} }
function test(name,yes,detail) {add(name, yes?'PASS':'WARN',detail||'');}
(async()=>{
  console.log('NOVA STAY | FINAL SECURITY AUDIT | READ-ONLY\n');
  const index=src('server/index.js'), auth=src('server/routes/auth.js'), middleware=src('server/middleware/requireAuth.js'), role=src('server/middleware/requireRole.js'), cust=src('server/routes/customerReservations.js'), activation=src('server/services/accountActivation.js');
  if (![index,auth,middleware,role,cust,activation].every(Boolean)) {add('Required source files','FAIL','Start from hotel-reservation-system root');process.exitCode=2;return;}
  test('Registration rate limit', /app\.use\(["']\/api\/auth\/register["'],\s*rateLimit\s*\(/.test(index), 'If WARN apply previously prepared registration patch');
  test('Login rate limit', /app\.use\(["']\/api\/auth\/login["'],\s*rateLimit\s*\(/.test(index));
  test('Security headers', /app\.use\(helmet\(/.test(index));
  test('JSON body size limit', /express\.json\(\{\s*limit:/.test(index));
  test('JWT algorithm / issuer / audience', /algorithms:\s*\[["']HS256["']\]/.test(middleware)&&/issuer:\s*["']nova-stay["']/.test(middleware)&&/audience:\s*["']nova-stay-users["']/.test(middleware));
  test('Admin DB role validation', /SELECT role FROM users WHERE id/.test(role));
  test('Customer user_id ownership SQL', /user_id\s*=\s*\$2/.test(cust));
  test('Account activation: consumed token', /consumed_at/.test(activation));
  test('Account activation disabled in production', /NODE_ENV\s*!==\s*["']production["']/.test(activation)||/NODE_ENV\s*===\s*["']production["']/.test(activation));
  test('No dangerouslySetInnerHTML in provided main screens', !['client/src/App.jsx','client/src/MyReservations.jsx','client/src/AdminDashboard.jsx'].some(p=>/dangerouslySetInnerHTML/.test(src(p)||'')));
  let pool;
  try {
    const dotenv = require(path.join(root,'server/node_modules/dotenv'));
    dotenv.config({path:path.join(root,'server/.env'),quiet:true});
    pool = require(path.join(root,'server/db.js'));
    await pool.query('SELECT 1');
    add('PostgreSQL connection','PASS');
    const constraints=await pool.query(`SELECT conname, contype, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid = 'reservations'::regclass`);
    const hasExclusion=constraints.rows.some(r=>r.contype==='x' && /room_id|room/i.test(r.definition) && /daterange|check_in/i.test(r.definition));
    test('DB prevents overlapping bookings (exclusion constraint)', hasExclusion,'Must be PASS before claiming concurrency safety');
    const unique=await pool.query(`SELECT pg_get_expr(i.indexprs, i.indrelid) AS expr
      FROM pg_index i
      WHERE i.indrelid = 'public.users'::regclass
        AND i.indexrelid = to_regclass('public.users_email_unique_normalized')
        AND i.indisunique AND i.indisvalid AND i.indisready
        AND i.indpred IS NULL AND i.indnkeyatts = 1`);
    test('DB normalized email UNIQUE', unique.rows.some(r => /lower\s*\(.*(?:btrim|trim)\s*\(.*email/i.test(r.expr || '')));
    const duplicates=await pool.query('SELECT 1 FROM users GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1 LIMIT 1');
    test('No duplicate normalized email',duplicates.rowCount===0);
    const overlap=await pool.query(`SELECT 1 FROM reservations a JOIN reservations b ON a.id < b.id AND a.room_id=b.room_id AND a.status <> 'cancelled' AND b.status <> 'cancelled' AND a.check_in < b.check_out AND a.check_out > b.check_in LIMIT 1`);
    test('No existing overlapping active bookings', overlap.rowCount===0);
  } catch(e) {add('DB read-only checks','WARN', 'Unavailable or schema differs: '+e.message.replace(/password[^ ]*/ig,'[redacted]').slice(0,140));}
  finally {if(pool && typeof pool.end==='function')await pool.end().catch(()=>{});}
  try {
    const options={cwd:path.join(root,'server'),encoding:'utf8',timeout:60000,maxBuffer:10*1024*1024};
    const p=process.platform==='win32'
      ? spawnSync('cmd.exe',['/d','/c','npm.cmd audit --omit=dev --json'],options)
      : spawnSync('npm',['audit','--omit=dev','--json'],options);
    if(p.error) throw p.error;
    const report=JSON.parse(p.stdout||'{}');
    const v=report.metadata?.vulnerabilities;
    if(!v) add('npm production dependency audit','WARN','No audit metadata; check network/npm');
    else {const high=(v.high||0)+(v.critical||0);add('npm production dependency audit',high===0?'PASS':'WARN',`critical=${v.critical||0}, high=${v.high||0}, moderate=${v.moderate||0}, low=${v.low||0}`);}
  } catch(e){add('npm production dependency audit','WARN','Cannot complete: '+e.message.slice(0,110));}
  const summary={passed:results.filter(x=>x.status==='PASS').length,warnings:results.filter(x=>x.status==='WARN').length,failed:results.filter(x=>x.status==='FAIL').length,results};
  fs.writeFileSync(path.join(require('node:os').tmpdir(),'NOVA_STAY_SECURITY_FINAL_RESULT.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(`\nRESULT: ${summary.passed} PASS | ${summary.warnings} WARN | ${summary.failed} FAIL`);
  console.log('Report: '+path.join(require('node:os').tmpdir(),'NOVA_STAY_SECURITY_FINAL_RESULT.json'));
  if(summary.failed || summary.warnings)process.exitCode=2;
})();
