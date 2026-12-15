/** drywall scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"drywall", name:"Drywall", sub:"Hang, finish, and repair", countable:true, max:4};
export const catalog = { label:"Drywall", title:"Drywall", sub:"Hang, finish, repair, texture & ceilings",
  priceNote:"Tear-out already includes haul-off. Don't also add the haul fee.",
  groups:[
    {name:"Demo & Prep", items:[
      {id:"dw-demo-haul", name:"Tear out existing drywall & haul off", unit:"Sq. Ft.", cost:2.50, sub:1.13},
      {id:"dw-haul", name:"Old materials haul & disposal (home)", unit:"1 time fee", cost:550, sub:247.50},
      {id:"dw-asbestos-test", name:"Asbestos test before popcorn/demo (pre-1978 homes)", unit:"unit(s)", cost:55, sub:24.75},
    ]},
    {name:"Hang & Finish — Walls", items:[
      {id:"dw-wall-l4", name:"New drywall walls — hang, tape & finish Level 4", unit:"Sq. Ft.", cost:4.58, sub:2.06},
      {id:"dw-typex-upgrade", name:"Upgrade to 5/8\" Type X fire-rated board (add-on)", unit:"Sq. Ft.", cost:0.60, sub:0.27},
      {id:"dw-moisture-upgrade", name:"Upgrade to moisture/mold-resistant board (add-on)", unit:"Sq. Ft.", cost:0.20, sub:0.09},
    ]},
    {name:"Ceilings", items:[
      {id:"dw-ceiling-l4", name:"New drywall ceiling — hang, tape & finish Level 4", unit:"Sq. Ft.", cost:5.50, sub:2.48},
      {id:"dw-ceiling-patch", name:"Ceiling patch (up to about 4 SF)", unit:"unit(s)", cost:400, sub:180},
      {id:"dw-popcorn-remove", name:"Popcorn ceiling removal (no finish)", unit:"Sq. Ft.", cost:2.00, sub:0.90},
      {id:"dw-popcorn-skim", name:"Popcorn removal + smooth skim coat", unit:"Sq. Ft.", cost:4.00, sub:1.80},
    ]},
    {name:"Repairs & Patches", items:[
      {id:"dw-patch-small", name:"Small patch — hole under 6\"", unit:"unit(s)", cost:137.50, sub:61.88},
      {id:"dw-patch-medium", name:"Medium patch — 6\"–18\", texture match included", unit:"unit(s)", cost:212.50, sub:95.63},
      {id:"dw-patch-large", name:"Large panel repair — over 18\"", unit:"unit(s)", cost:350, sub:157.50},
      {id:"dw-repair-area", name:"Drywall repair by area (larger sections)", unit:"Sq. Ft.", cost:4.53, sub:2.04},
      {id:"dw-water-damage", name:"Water-damaged wall/ceiling section — cut out & replace", unit:"unit(s)", cost:1090, sub:490.50},
    ]},
    {name:"Texture & Finish Level", items:[
      {id:"dw-level5", name:"Level 5 skim coat upgrade (add-on)", unit:"Sq. Ft.", cost:1.30, sub:0.59},
      {id:"dw-texture-orange", name:"Orange peel texture", unit:"Sq. Ft.", cost:0.95, sub:0.43},
      {id:"dw-texture-knockdown", name:"Knockdown texture", unit:"Sq. Ft.", cost:1.25, sub:0.56},
    ]},
    {name:"Trim & Extras", items:[
      {id:"dw-corner-bead", name:"Corner bead — outside corners", unit:"LF", cost:4.00, sub:1.80},
      {id:"dw-insulation", name:"Wall insulation behind drywall", unit:"Sq. Ft.", cost:11.36, sub:5.11},
    ]},
  ]
};
export const wizard = [
  {key:"scope", prompt:"What drywall work is needed?", type:"choice", options:[
    {label:"New hang — open framing / new walls", effects:[]},
    {label:"Replace existing drywall (tear out + new)", effects:[]},
    {label:"Repairs & patches only", effects:[]},
    {label:"Popcorn ceiling removal", effects:[]},
  ]},
  {key:"demo", showIf:a=>a.scope===1, prompt:"Tear out the old drywall? Set square feet (walls + ceiling).", type:"tally", rows:[
    {id:"dw-demo-haul", label:"Tear out existing drywall & haul off", unit:"Sq. Ft.", max:2000},
  ]},
  {key:"prep", prompt:"Prep and disposal — set quantities. Tear-out already includes haul-off.", type:"tally", rows:[
    {id:"dw-haul", label:"Old materials haul & disposal (home)", unit:"1 time fee", max:1},
    {id:"dw-asbestos-test", label:"Asbestos test (pre-1978 homes)", unit:"unit(s)", max:3},
  ]},
  {key:"walls-sf", showIf:a=>a.scope===0||a.scope===1, prompt:"How many square feet of wall drywall? A 12x12 room with 8 ft walls is about 384 SF.", type:"tally", rows:[
    {id:"dw-wall-l4", label:"New drywall walls — hang, tape & finish Level 4", unit:"Sq. Ft.", max:2000},
  ]},
  {key:"ceiling", showIf:a=>a.scope===0||a.scope===1, prompt:"Is the ceiling included?", type:"choice", options:[
    {label:"No — walls only", effects:[]},
    {label:"Yes — typical 12x12 ceiling (144 SF)", effects:[{id:"dw-ceiling-l4",qty:144}]},
    {label:"Yes — I'll enter the square feet", effects:[]},
  ]},
  {key:"ceiling-sf", showIf:a=>(a.scope===0||a.scope===1)&&a.ceiling===2, prompt:"Ceiling square feet?", type:"tally", rows:[
    {id:"dw-ceiling-l4", label:"New drywall ceiling — hang, tape & finish Level 4", unit:"Sq. Ft.", max:1500},
  ]},
  {key:"board", showIf:a=>a.scope===0||a.scope===1, prompt:"Any specialty board? Enter the square feet that needs it.", type:"tally", rows:[
    {id:"dw-typex-upgrade", label:"5/8\" Type X fire-rated (garage walls and ceilings)", unit:"Sq. Ft.", max:2000},
    {id:"dw-moisture-upgrade", label:"Moisture/mold-resistant (baths, laundry)", unit:"Sq. Ft.", max:1000},
  ]},
  {key:"repairs", showIf:a=>a.scope===2||a.scope===1, prompt:"Repairs and patches — set quantities.", type:"tally", rows:[
    {id:"dw-patch-small", label:"Small patch — hole under 6\"", unit:"unit(s)", max:20},
    {id:"dw-patch-medium", label:"Medium patch — 6\"–18\"", unit:"unit(s)", max:20},
    {id:"dw-patch-large", label:"Large panel repair — over 18\"", unit:"unit(s)", max:10},
    {id:"dw-ceiling-patch", label:"Ceiling patch (up to about 4 SF)", unit:"unit(s)", max:10},
    {id:"dw-repair-area", label:"Drywall repair by area", unit:"Sq. Ft.", max:500},
    {id:"dw-water-damage", label:"Water-damaged section — cut out and replace", unit:"unit(s)", max:5},
  ]},
  {key:"popcorn", showIf:a=>a.scope===3, prompt:"Popcorn ceiling — which scope? Set square feet.", type:"tally", rows:[
    {id:"dw-popcorn-remove", label:"Popcorn removal only", unit:"Sq. Ft.", max:2000},
    {id:"dw-popcorn-skim", label:"Popcorn removal + smooth skim coat", unit:"Sq. Ft.", max:2000},
  ]},
  {key:"finish", prompt:"Finish level?", type:"choice", options:[
    {label:"Level 4 — standard, ready for paint", effects:[]},
    {label:"Level 5 — skim coat (typical 12x12 walls + ceiling, 528 SF)", effects:[{id:"dw-level5",qty:528}]},
    {label:"Level 5 — I'll enter the square feet", effects:[]},
  ]},
  {key:"finish-sf", showIf:a=>a.finish===2, prompt:"Level 5 square feet?", type:"tally", rows:[
    {id:"dw-level5", label:"Level 5 skim coat upgrade", unit:"Sq. Ft.", max:3000},
  ]},
  {key:"texture", prompt:"Texture?", type:"choice", options:[
    {label:"Smooth — no texture", effects:[]},
    {label:"Orange peel", effects:[]},
    {label:"Knockdown", effects:[]},
  ]},
  {key:"texture-sf", showIf:a=>a.texture>0, prompt:"Texture square feet? A typical 12x12 room, walls plus ceiling, is 528 SF.", type:"tally", rows:[
    {id:"dw-texture-orange", label:"Orange peel texture", unit:"Sq. Ft.", max:3000},
    {id:"dw-texture-knockdown", label:"Knockdown texture", unit:"Sq. Ft.", max:3000},
  ]},
  {key:"extras", prompt:"Corner bead, insulation, or other extras?", type:"tally", rows:[
    {id:"dw-corner-bead", label:"Corner bead — outside corners", unit:"LF", max:300},
    {id:"dw-insulation", label:"Wall insulation behind drywall", unit:"Sq. Ft.", max:1000},
  ]},
];
