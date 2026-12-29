// Run with the CommonJS build of lib/service-planner.ts as the first argument.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { plannerPicks, planningMonths, servicePlan, planText } = require(
  path.resolve(process.argv[2], "lib/service-planner.js")
);
/* eslint-enable @typescript-eslint/no-require-imports */
const today = new Date("2026-12-29T10:30:00Z");
const months = planningMonths("2026-12-29");
assert.deepEqual(months, ["2027-01", "2027-02", "2027-03"]);
const offer = (key, type = "sub") => ({key, name:key, type, url:"https://example.invalid"});
const film = (id, offers, more = {}) => ({
  id, name:id, kind:"movie", year:2000, offers, availabilityRegion:"GB", live:true,
  checked:today.toISOString(), ...more,
});
const release = {kind:"streaming", region:"GB", service:"apple", date:"2027-03-11",
  label:"Apple TV", verifiedOn:"2026-12-26", sourceUrl:"https://example.invalid"};
const one = film("A", [offer("netflix"),offer("disney","free"),offer("apple","rent")]);
const picks = plannerPicks([
  one, {...one,id:"also-a"},
  film("B",[offer("netflix")],{checked:"2026-12-28T10:30:00.000Z"}),
  film("C",[],{upcomingRelease:release}),
  film("D",[offer("netflix")],{checked:"2026-12-28T10:29:59.999Z"}),
  film("E",[offer("netflix")],{availabilityRegion:"US"}),
  film("F",[offer("netflix","buy"),offer("disney","rent")]),
  film("G",[],{upcomingRelease:{...release,date:"2027-04-01"}}),
  film("H",[offer("netflix")],{live:false}),
  film("I",[],{upcomingRelease:{...release,region:"US"}}),
], "GB", months, today);
assert.equal(picks.length,9);
assert.deepEqual(picks[0].keys, ["netflix","disney"]);
assert.deepEqual(picks[1].keys, ["netflix"]);
assert.deepEqual([picks[2].keys,picks[2].from], [["apple"],2]);
assert.ok(picks.slice(3).every(p => !p.keys.length));
assert.equal(picks[3].reason,"Check availability");
assert.equal(picks[6].reason,"Outside these months");
const service = (key, amount, current=true) => ({ key,name:key,current,locked:false,cost:{amount,cycle:"month"} });
const annual = {...service("disney",9900),cost:{amount:9900,cycle:"year"}};
const plan = servicePlan([service("netflix",800),annual,service("apple",1000,false)],picks);
assert.equal(plan(824).suggested,null);
const example = plan(1825);
assert.equal(example.minimum,1825);
assert.equal(example.baseline.total,4875);
assert.equal(example.suggested.total,4275);
assert.equal(example.suggested.missed.length,6);
assert.deepEqual(example.suggested.months[2].picks.map(p=>p.title.name),["C"]);
assert.ok(example.suggested.months.every(m=>m.services.includes(annual)));
assert.match(planText(example.suggested, months,"US",1825,false),/\$42.75/);
assert.equal(plan(1824).suggested.missed.length,7);
assert.equal(servicePlan([service("netflix",0)],picks)(0).suggested.total,0);
assert.equal(servicePlan([],[])(0).baseline.total,0);

// Independent exhaustive reference. Allow repeat subscriptions, every budget,
// overlapping providers, releases, optional services and all lock combinations.
let cases = 0;
const names = ["netflix","disney","apple"];
for (let subset=0;subset<64;subset++) {
  const options = [1,2,4,3,5,6].map((m,i)=>({
    title:{id:String(i)},keys:names.filter((_,k)=>m&(1<<k)),from:i===1?1:i===2?2:0,
  })).filter((_,i)=>subset&(1<<i));
  for(let locks=0;locks<8;locks++) {
    const prices=[800,600,1000];
    const services=names.map((key,i)=>({...service(key,prices[i],i!==2),locked:!!(locks&(1<<i))}));
    const solve=servicePlan(services,options);
    let minimum=Infinity;
    const possible=[];
    for(let code=0;code<512;code++) {
      const months=[code&7,(code>>3)&7,code>>6];
      if(months.some(m=>(m&locks)!==locks))continue;
      const fees=months.map(m=>prices.reduce((v,p,k)=>v+((m&(1<<k))?p:0),0));
      const covered=options.filter(p=>months.some((m,t)=>t>=p.from &&
        names.some((key,i)=>p.keys.includes(key)&&(m&(1<<i))))).length;
      const peak=Math.max(...fees);
      if(covered===options.length)minimum=Math.min(minimum,peak);
      possible.push({covered,peak,total:fees[0]+fees[1]+fees[2]});
    }
    possible.sort((a,b)=>b.covered-a.covered||a.total-b.total);
    for(const cap of [0,600,800,1000,1200,1400,1600,1800,2400]){
      const expected=possible.find(v=>v.peak<=cap);
      const result=solve(cap);
      assert.equal(result.minimum,minimum);
      assert.equal(result.suggested?.total,expected?.total);
      if(expected) {
        const placed=result.suggested.months.flatMap(m=>m.picks);
        assert.equal(new Set(placed).size,expected.covered);
        assert.equal(placed.length,expected.covered);
        assert.ok(result.suggested.months.every(m=>m.cost<=cap));
      }
      cases++;
    }
  }
}
console.log("PASS listings, dates, annual commitments, currencies and",cases,"exhaustive comparisons.");
