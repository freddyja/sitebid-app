/** engineering scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"engineering", name:"Engineering Only", sub:"Plans & permitting", countable:false};
export const catalog = { label:"Engineering", title:"Engineering & Permitting", sub:"Site assessment, plans, permitting", priceNote:null,
  groups:[
    {name:"Engineering & Permitting", items:[
      {id:"eng-site-visit", name:"Site Visit & Letter for Wall Assessment", unit:"per wall", cost:1500, sub:675},
      {id:"eng-measurements", name:"Measurements & Floor Plans", unit:"1 time fee", cost:1751.11, sub:788},
      {id:"eng-permit-mgmt", name:"Full Permitting Process Management", unit:"1 time fee", cost:2000, sub:900},
      {id:"eng-permit-fees", name:"All Permit Fees", unit:"1 time fee", cost:2000, sub:900},
      {id:"eng-structural-plans", name:"Structural Plans by Architect — Allowance", unit:"1 time fee", cost:6000, sub:6000, material:true},
      {id:"eng-smoke-alarms", name:"Smoke Alarms — material & install", unit:"unit(s)", cost:200, sub:90},
      {id:"eng-beam", name:"Structural Beam Addition (price per plans)", unit:"1 time fee", cost:0, sub:0},
    ]},
  ]
};
export const wizard = [
  {key:"items", prompt:"Permits & engineering — set quantities for whatever this project needs. (Asked once for the whole project.)", type:"tally", rows:[
    {id:"eng-site-visit", label:"Site visit & letter", unit:"per wall", max:6},
    {id:"eng-measurements", label:"Measurements & floor plans", unit:"1 time fee", max:1},
    {id:"eng-permit-mgmt", label:"Full permitting process management", unit:"1 time fee", max:1},
    {id:"eng-permit-fees", label:"All permit fees", unit:"1 time fee", max:1},
    {id:"eng-structural-plans", label:"Structural plans by architect", unit:"1 time fee", max:1},
    {id:"eng-beam", label:"Structural beam addition (price per plans)", unit:"1 time fee", max:1},
    {id:"eng-smoke-alarms", label:"Smoke alarms", unit:"unit(s)", max:10},
  ]},
];
