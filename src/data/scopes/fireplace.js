/** fireplace scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"fireplace", name:"Fireplace", sub:"Remodel", countable:true, max:2};
export const catalog = { label:"Fireplace", title:"Fireplace Remodel", sub:"Verify fuel type before quoting — gas requires permitting", priceNote:"Propane/natural gas requires permitting; no conversion TO gas — only conversion to electric.",
  groups:[
    {name:"Fireplace System Upgrade", items:[
      {id:"f-design", name:"Additional design (fireplace)", unit:"1 time fee", cost:1000, sub:450},
      {id:"f-framing", name:"Fireplace framing", unit:"LF", cost:224.44, sub:101},
      {id:"f-hardibacker", name:"Hardi backer fireproof walls install (code: 6\" around opening)", unit:"Sq. Ft.", cost:20, sub:9},
      {id:"f-system-install", name:"Fireplace system install (no vent connection change; +$800 if change)", unit:"unit(s)", cost:3500, sub:1575},
      {id:"f-system-material", name:"Fireplace System — Material Allowance", unit:"unit(s)", cost:5500, sub:5500, material:true},
      {id:"f-wiring", name:"New dedicated 120v wiring install", unit:"unit(s)", cost:1688.89, sub:760},
      {id:"f-breaker", name:"Update electrical breaker", unit:"unit(s)", cost:315.56, sub:142},
      {id:"f-gfi", name:"GFI outlet install (for control panel)", unit:"unit(s)", cost:300, sub:135},
      {id:"f-gas-line", name:"Moving gas lines (price separately over 3 ft / new lines)", unit:"LF", cost:2000, sub:900},
      {id:"f-drywall", name:"Drywall repair", unit:"Sq. Ft.", cost:20, sub:9},
      {id:"f-drywall-new", name:"New drywall", unit:"per 8x4 sheet", cost:300, sub:135},
      {id:"f-tile-install", name:"Fireplace wall tile — install", unit:"Sq. Ft.", cost:22.22, sub:10},
      {id:"f-tile-material", name:"Fireplace Wall Tile — Allowance (+15% waste; 30% herringbone)", unit:"Sq. Ft.", cost:22, sub:22, material:true},
      {id:"f-grout-material", name:"Grout — Material Allowance (~200 SF surface)", unit:"per 25 lb bag", cost:55, sub:55, material:true},
      {id:"f-stone-install", name:"Stone — install", unit:"Sq. Ft.", cost:55.56, sub:25},
      {id:"f-stone-material", name:"Stone — Material Allowance (Level 1, ~5'x10' slab)", unit:"per slab", cost:2500, sub:2500, material:true},
      {id:"f-shiplap-install", name:"Shiplap wall — install", unit:"Sq. Ft.", cost:28.89, sub:13},
      {id:"f-shiplap-material", name:"Shiplap — Material Allowance", unit:"Sq. Ft.", cost:11, sub:11, material:true},
      {id:"f-mantel-framing", name:"Mantel framing", unit:"LF", cost:224.44, sub:101},
      {id:"f-mantel-install", name:"Mantel install", unit:"unit(s)", cost:1000, sub:450},
      {id:"f-mantel-material", name:"Mantel — Material Allowance", unit:"unit(s)", cost:1650, sub:1650, material:true},
      {id:"f-cabinets", name:"Built-in cabinets — installation (0–29 LF, Standard level)", unit:"1 time fee", cost:2751.11, sub:1238},
      {id:"f-upper-cabinets", name:"Upper cabinets", unit:"per LF", cost:584.44, sub:263},
      {id:"f-lower-cabinets", name:"Lower cabinets", unit:"per LF", cost:584.44, sub:263},
      {id:"f-glass-cabinets", name:"Glass cabinets (full height)", unit:"per LF", cost:1015.56, sub:457},
      {id:"f-deco-panels", name:"Deco panels", unit:"per LF", cost:291.11, sub:131},
      {id:"f-shelves", name:"Floating shelves — install (incl. stain or paint)", unit:"per LF", cost:300, sub:135},
      {id:"f-shelves-material", name:"Floating Shelves — Material Allowance", unit:"unit(s)", cost:330, sub:330, material:true},
    ]},
  ]
};
export const wizard = [
  {key:"fuel", prompt:"Fuel type — electric, propane, or natural gas?", type:"choice", options:[
    {label:"Electric", effects:[]},{label:"Propane / natural gas (permitting required)", effects:[]},
  ]},
  {key:"design", prompt:"Additional design needed?", type:"choice", options:[
    {label:"No", effects:[]},{label:"Yes", effects:[{id:"f-design",qty:1}]},
  ]},
  {key:"prep", prompt:"Framing & fireproofing prep — set quantities.", type:"tally", rows:[
    {id:"f-framing", label:"Fireplace framing", unit:"LF", max:20},
    {id:"f-hardibacker", label:"Hardi backer fireproof walls (6\" around opening)", unit:"Sq. Ft.", max:100},
    {id:"f-drywall", label:"Drywall repair", unit:"Sq. Ft.", max:100},
    {id:"f-drywall-new", label:"New drywall", unit:"per 8x4 sheet", max:10},
  ]},
  {key:"system", prompt:"New fireplace system install?", type:"choice", options:[
    {label:"No — finish work only", effects:[]},
    {label:"Yes — new system", effects:[{id:"f-system-install",qty:1},{id:"f-system-material",qty:1}]},
  ]},
  {key:"electrical", prompt:"Electrical & gas work needed?", type:"tally", rows:[
    {id:"f-wiring", label:"New dedicated 120v wiring", unit:"unit(s)", max:2},
    {id:"f-breaker", label:"Update electrical breaker", unit:"unit(s)", max:2},
    {id:"f-gfi", label:"GFI outlet install", unit:"unit(s)", max:2},
    {id:"f-gas-line", label:"Moving gas lines (over 3ft / new lines)", unit:"LF", max:10},
  ]},
  {key:"finish", prompt:"Surround finish?", type:"choice", options:[
    {label:"None", effects:[]},{label:"Stone", effects:[]},{label:"Tile", effects:[]},{label:"Shiplap", effects:[]},
  ]},
  {key:"finish-stone-sf", showIf:a=>a.finish===1, prompt:"Square footage of stone?", type:"tally", rows:[
    {id:"f-stone-install", label:"Stone — install", unit:"Sq. Ft.", max:120},
    {id:"f-stone-material", label:"Stone — material allowance (slabs)", unit:"per slab", max:3},
  ]},
  {key:"finish-tile-sf", showIf:a=>a.finish===2, prompt:"Square footage of tile?", type:"tally", rows:[
    {id:"f-tile-install", label:"Fireplace wall tile — install", unit:"Sq. Ft.", max:120},
    {id:"f-tile-material", label:"Fireplace wall tile — material allowance", unit:"Sq. Ft.", max:120},
    {id:"f-grout-material", label:"Grout — material allowance", unit:"per 25 lb bag", max:10},
  ]},
  {key:"finish-shiplap-sf", showIf:a=>a.finish===3, prompt:"Square footage of shiplap?", type:"tally", rows:[
    {id:"f-shiplap-install", label:"Shiplap wall — install", unit:"Sq. Ft.", max:120},
    {id:"f-shiplap-material", label:"Shiplap — material allowance", unit:"Sq. Ft.", max:120},
  ]},
  {key:"mantel", prompt:"Mantel?", type:"choice", options:[
    {label:"No", effects:[]},{label:"Yes", effects:[{id:"f-mantel-framing",qty:6},{id:"f-mantel-install",qty:1},{id:"f-mantel-material",qty:1}]},
  ]},
  {key:"builtins", prompt:"Built-ins around the fireplace — set quantities.", type:"tally", rows:[
    {id:"f-cabinets", label:"Built-in cabinets (0–29 LF, Standard level)", unit:"1 time fee", max:1},
    {id:"f-upper-cabinets", label:"Upper cabinets", unit:"per LF", max:15},
    {id:"f-lower-cabinets", label:"Lower cabinets", unit:"per LF", max:15},
    {id:"f-glass-cabinets", label:"Glass cabinets (full height)", unit:"per LF", max:15},
    {id:"f-deco-panels", label:"Deco panels", unit:"per LF", max:15},
    {id:"f-shelves", label:"Floating shelves — install", unit:"per LF", max:15},
    {id:"f-shelves-material", label:"Floating shelves — material allowance", unit:"unit(s)", max:4},
  ]},
];
