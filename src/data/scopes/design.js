/** design scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"design", name:"Design Only", sub:"No build — design package", countable:false};
export const catalog = { label:"Design Only", title:"Design Services", sub:"Flat-fee design packages", priceNote:"1 revision included per package; $199/round after.",
  groups:[
    {name:"Bathrooms", items:[
      {id:"d-powder", name:"Powder Bath Design", unit:"1 time fee", cost:1194, sub:995},
      {id:"d-guest-bath", name:"Guest Bathroom Design", unit:"1 time fee", cost:2034, sub:1695},
      {id:"d-primary-bath", name:"Primary Bathroom Design", unit:"1 time fee", cost:4194, sub:3495},
    ]},
    {name:"Kitchen", items:[
      {id:"d-kitchen", name:"Kitchen Design", unit:"1 time fee", cost:5994, sub:4995},
    ]},
    {name:"Living Spaces", items:[
      {id:"d-living", name:"Living Room Design", unit:"1 time fee", cost:1554, sub:1295},
      {id:"d-great-room", name:"Great Room / Family Room Design", unit:"1 time fee", cost:2394, sub:1995},
      {id:"d-dining", name:"Dining Room Design", unit:"1 time fee", cost:1194, sub:995},
      {id:"d-office", name:"Home Office Design", unit:"1 time fee", cost:1554, sub:1295},
      {id:"d-guest-bed", name:"Guest Bedroom Design", unit:"1 time fee", cost:1194, sub:995},
      {id:"d-primary-bed", name:"Primary Bedroom Design", unit:"1 time fee", cost:2394, sub:1995},
    ]},
    {name:"Specialty Spaces", items:[
      {id:"d-mudroom", name:"Mudroom Design", unit:"1 time fee", cost:1194, sub:995},
      {id:"d-laundry", name:"Laundry Room Design", unit:"1 time fee", cost:1554, sub:1295},
      {id:"d-butlers-pantry", name:"Butler's Pantry Design", unit:"1 time fee", cost:1554, sub:1295},
      {id:"d-wet-bar", name:"Wet Bar Design", unit:"1 time fee", cost:1674, sub:1395},
      {id:"d-wine-cellar", name:"Wine Cellar Design (starting at)", unit:"1 time fee", cost:2394, sub:1995},
    ]},
    {name:"Whole-Home Finish Selections", items:[
      {id:"d-whole-2500", name:"Whole-Home Finish Selections — up to 2,500 SF", unit:"1 time fee", cost:4200, sub:3500},
      {id:"d-whole-4000", name:"Whole-Home Finish Selections — 2,500–4,000 SF", unit:"1 time fee", cost:6600, sub:5500},
      {id:"d-whole-6000", name:"Whole-Home Finish Selections — 4,000–6,000 SF", unit:"1 time fee", cost:9000, sub:7500},
      {id:"d-whole-6000plus", name:"Whole-Home Finish Selections — 6,000+ SF (starting at)", unit:"1 time fee", cost:12000, sub:10000},
    ]},
    {name:"Add-Ons", items:[
      {id:"d-revision", name:"Additional design revision", unit:"per round", cost:238.8, sub:199},
      {id:"d-furnishing", name:"Furnishing design add-on package (starting at)", unit:"1 time fee", cost:1554, sub:1295},
    ]},
  ]
};
export const wizard = [
  {key:"rooms", prompt:"Which design packages apply?", type:"tally", rows:[
    {id:"d-powder", label:"Powder Bath Design", unit:"1 time fee", max:1},
    {id:"d-guest-bath", label:"Guest Bathroom Design", unit:"1 time fee", max:2},
    {id:"d-primary-bath", label:"Primary Bathroom Design", unit:"1 time fee", max:1},
    {id:"d-kitchen", label:"Kitchen Design", unit:"1 time fee", max:1},
  ]},
  {key:"living", prompt:"Living spaces?", type:"tally", rows:[
    {id:"d-living", label:"Living Room Design", unit:"1 time fee", max:1},
    {id:"d-great-room", label:"Great Room / Family Room Design", unit:"1 time fee", max:1},
    {id:"d-dining", label:"Dining Room Design", unit:"1 time fee", max:1},
    {id:"d-office", label:"Home Office Design", unit:"1 time fee", max:1},
    {id:"d-guest-bed", label:"Guest Bedroom Design", unit:"1 time fee", max:2},
    {id:"d-primary-bed", label:"Primary Bedroom Design", unit:"1 time fee", max:1},
  ]},
  {key:"specialty", prompt:"Specialty spaces?", type:"tally", rows:[
    {id:"d-mudroom", label:"Mudroom Design", unit:"1 time fee", max:1},
    {id:"d-laundry", label:"Laundry Room Design", unit:"1 time fee", max:1},
    {id:"d-butlers-pantry", label:"Butler's Pantry Design", unit:"1 time fee", max:1},
    {id:"d-wet-bar", label:"Wet Bar Design", unit:"1 time fee", max:1},
    {id:"d-wine-cellar", label:"Wine Cellar Design (starting at)", unit:"1 time fee", max:1},
  ]},
  {key:"wholehome", prompt:"Whole-home finish selections?", type:"choice", options:[
    {label:"No", effects:[]},
    {label:"Up to 2,500 SF", effects:[{id:"d-whole-2500",qty:1}]},
    {label:"2,500–4,000 SF", effects:[{id:"d-whole-4000",qty:1}]},
    {label:"4,000–6,000 SF", effects:[{id:"d-whole-6000",qty:1}]},
    {label:"6,000+ SF (starting at)", effects:[{id:"d-whole-6000plus",qty:1}]},
  ]},
  {key:"addons", prompt:"Any add-ons?", type:"tally", rows:[
    {id:"d-revision", label:"Additional design revision", unit:"per round", max:3},
    {id:"d-furnishing", label:"Furnishing design add-on package (starting at)", unit:"1 time fee", max:1},
  ]},
];
