/** custom scope. Ids and prices are unchanged from the combined catalog. */
export const tile = {key:"custom", name:"Custom Project", sub:"Anything else — name it & price it line by line", countable:true, max:4, group:"custom"};
export const catalog = { label:"Custom Project", title:"Custom Project", sub:"Anything that isn't on the price list — priced line by line", customOnly:true,
  priceNote:"Custom build — add each line with your cost. The price fills in at your usual markup (you can change it). Tap <b>Rename</b> to name this area.",
  starters:[
    {name:"Labor — build & install", unit:"1 time fee"}, {name:"Carpentry / millwork", unit:"per LF"}, {name:"Electrical", unit:"each"},
    {name:"Plumbing", unit:"each"}, {name:"Paint or stain finish", unit:"1 time fee"}, {name:"Demo, protection & patch", unit:"1 time fee"},
    {name:"Haul-away & cleanup", unit:"1 time fee"}, {name:"Materials — allowance", unit:"1 time fee", material:true},
  ],
  groups:[ {name:"Line items", items:[] } ]
};
export const wizard = [];
