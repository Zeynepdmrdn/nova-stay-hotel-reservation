// NOVA STAY read-only API smoke test. No DB writes, no accounts, no bookings created.
"use strict";
const API = (process.env.NOVA_API_BASE || "http://127.0.0.1:3001").replace(/\/$/, "");
const future = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const validRange = `checkIn=${future(30)}&checkOut=${future(33)}`;
const tests = [
  ["Health", "/api/health", 200, (v)=>v.success===true],
  ["PostgreSQL", "/api/db-health", 200, (v)=>v.success===true],
  ["Room list", "/api/rooms", 200, (v)=>Array.isArray(v) && v.length>=1],
  ["Availability", `/api/availability?${validRange}&guests=2`, 200, Array.isArray],
  ["Invalid date rejected", "/api/availability?checkIn=2020-01-01&checkOut=2020-01-02&guests=2", 400],
  ["Invalid guest count rejected", `/api/availability?${validRange}&guests=999`, 400],
  ["Admin requires login", "/api/admin/reservations", 401],
  ["Customer requires login", "/api/customer/reservations", 401],
  ["Profile requires login", "/api/auth/me", 401],
];
(async()=>{
 let passed=0, failed=0;
 for(const [name,path,status,validate] of tests){
  try{
   const response=await fetch(API+path,{signal:AbortSignal.timeout(8000),redirect:'manual'});
   const obj=await response.json().catch(()=>null);
   const ok=response.status===status && (!validate || validate(obj));
   if(ok)passed++;else failed++;
   console.log(`${ok?'PASS':'FAIL'} | ${name} | HTTP ${response.status}, expected ${status}`);
  }catch(err){failed++;console.log(`FAIL | ${name} | ${err.message}`)}
 }
 console.log(`\nSONUC: ${passed} PASS, ${failed} FAIL (yalnizca okuma)`);
 process.exitCode=failed?1:0;
})().catch(err=>{console.error(err);process.exitCode=1});
