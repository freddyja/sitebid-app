/** drybar scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"drybar", name:"Dry Bar", sub:"Built-in bar / beverage station", countable:true, max:3, group:"custom"};
export const catalog = { label:"Dry Bar", title:"Dry Bar", sub:"Built-in bar / beverage station — priced line by line", customOnly:true,
  priceNote:"Custom build — add each line with your cost. The price fills in at your usual markup (you can change it). Tap a suggestion to fill in the name.",
  starters:[
    {name:"Base cabinets — build & install", unit:"per LF"}, {name:"Upper cabinets / open shelving", unit:"per LF"}, {name:"Floating / glass shelves", unit:"per LF"},
    {name:"Countertop — fabricate & install", unit:"Sq. Ft."}, {name:"Backsplash — install", unit:"Sq. Ft."},
    {name:"Plumbing rough-in & bar sink install", unit:"each"}, {name:"Dedicated outlet / circuit (beverage fridge)", unit:"each"},
    {name:"Beverage fridge / wine cooler — install", unit:"each"}, {name:"LED & accent lighting", unit:"each"},
    {name:"Demo, protection & patch", unit:"1 time fee"}, {name:"Paint or stain finish", unit:"1 time fee"}, {name:"Haul-away & cleanup", unit:"1 time fee"},
    {name:"Countertop material — allowance", unit:"Sq. Ft.", material:true}, {name:"Bar sink & faucet — allowance", unit:"each", material:true},
    {name:"Backsplash tile — allowance", unit:"Sq. Ft.", material:true}, {name:"Hardware — allowance", unit:"1 time fee", material:true},
  ],
  groups:[ {name:"Dry Bar — line items", items:[] } ]
};
export const wizard = [];
