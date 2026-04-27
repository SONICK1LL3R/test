import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Search, Upload, Download, Plus, Trash2, Copy, Save, Printer, Wand2, Database, AlertCircle } from 'lucide-react';
import './styles.css';

const ALLERGENS = ['Celery','Cereals containing gluten','Crustaceans','Eggs','Fish','Lupin','Milk','Molluscs','Mustard','Nuts','Peanuts','Sesame','Soya','Sulphites'];
const IDDSI = ['Standard','Level 7 Easy to Chew','Level 6 Soft & Bite-Sized','Level 5 Minced & Moist','Level 4 Pureed'];
const HOMES = ['The Hawthorns','The Oaks','The Brambles','Old Vic','Old Hall','Vic Lodge','Cherry Tree Lodge','Kirk House','Orchard Lodge','The Reeds','Bardney'];

const uid = () => crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
const r = (v, dp=1) => Number(v || 0).toFixed(dp).replace(/\.0$/, '');

const emptyIngredient = () => ({ id: uid(), name: '', amount: 100, unit: 'g', kcal: 0, protein: 0, carbs: 0, fat: 0, saturates: 0, sugars: 0, fibre: 0, salt: 0, source: 'Manual', barcode: '', match: '' });
const starter = () => ({
  id: uid(), name: 'Chicken Saag Curry', home: 'Kirk House', mealType: 'Lunch / Dinner', category: 'Main Meal', status: 'Draft', servings: 8, portionSize: 'Approx. 280g', dietaryAim: 'Higher protein / balanced meal',
  description: 'Tender chicken cooked in a mildly spiced spinach-based curry sauce, served as a nutritious and flavourful main meal.',
  method: '1. Dice the chicken and prepare all vegetables.\n2. Cook onion and garlic in oil until softened.\n3. Add chicken and cook until sealed.\n4. Add spinach and spices, then simmer until cooked through.\n5. Stir through yoghurt at the end and serve hot.\n6. Check the chicken is cooked through before serving.',
  iddsiLevel: 'Standard', iddsiNotes: 'Texture modification must follow each individual SALT plan.', supportNotes: 'Support individuals to be involved where safe, such as washing vegetables, weighing ingredients, stirring, choosing sides or setting the table.', pecsPrompt: 'Clear PECS-style image of chicken saag curry in a bowl.', allergens: ['Milk'],
  ingredients: [
    { id: uid(), name: 'Chicken breast', amount: 800, unit: 'g', kcal: 120, protein: 23, carbs: 0, fat: 2.6, saturates: 0.7, sugars: 0, fibre: 0, salt: 0.2, source: 'Manual starter value', barcode: '', match: '' },
    { id: uid(), name: 'Spinach', amount: 400, unit: 'g', kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, saturates: 0.1, sugars: 0.4, fibre: 2.2, salt: 0.2, source: 'Manual starter value', barcode: '', match: '' },
    { id: uid(), name: 'Onion', amount: 200, unit: 'g', kcal: 40, protein: 1.1, carbs: 9.3, fat: 0.1, saturates: 0, sugars: 4.2, fibre: 1.7, salt: 0, source: 'Manual starter value', barcode: '', match: '' },
    { id: uid(), name: 'Reduced fat yoghurt', amount: 200, unit: 'g', kcal: 63, protein: 5.3, carbs: 7, fat: 1.5, saturates: 1, sugars: 7, fibre: 0, salt: 0.2, source: 'Manual starter value', barcode: '', match: '' },
    { id: uid(), name: 'Rapeseed oil', amount: 20, unit: 'g', kcal: 884, protein: 0, carbs: 0, fat: 100, saturates: 7, sugars: 0, fibre: 0, salt: 0, source: 'Manual starter value', barcode: '', match: '' }
  ]
});

function calc(recipe){
  const totals = recipe.ingredients.reduce((a, ing) => {
    const m = num(ing.amount) / 100;
    ['kcal','protein','carbs','fat','saturates','sugars','fibre','salt'].forEach(k => a[k] += num(ing[k]) * m);
    return a;
  }, {kcal:0,protein:0,carbs:0,fat:0,saturates:0,sugars:0,fibre:0,salt:0});
  const portions = Math.max(num(recipe.servings), 1);
  const per = Object.fromEntries(Object.entries(totals).map(([k,v]) => [k, v / portions]));
  return { totals, per };
}

function applyProduct(ing, product){
  const n = product.nutriments || {};
  return {
    ...ing,
    name: ing.name || product.product_name || ing.name,
    kcal: num(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? 0),
    protein: num(n.proteins_100g), carbs: num(n.carbohydrates_100g), fat: num(n.fat_100g), saturates: num(n['saturated-fat_100g']), sugars: num(n.sugars_100g), fibre: num(n.fiber_100g), salt: num(n.salt_100g),
    source: 'Open Food Facts', barcode: product.code || '', match: product.product_name || product.generic_name || 'Matched product'
  };
}

async function searchOpenFoodFacts(query){
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&countries_tags=en:united-kingdom&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,generic_name,brands,nutriments,allergens_tags,countries_tags`;
  const res = await fetch(url);
  if(!res.ok) throw new Error('Open Food Facts search failed');
  const data = await res.json();
  return data.products || [];
}

async function barcodeLookup(code){
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=code,product_name,generic_name,brands,nutriments,allergens_tags,countries_tags`);
  if(!res.ok) throw new Error('Barcode lookup failed');
  const data = await res.json();
  if(data.status !== 1) throw new Error('No product found for barcode');
  return data.product;
}

function Stat({label,value}){return <div className="stat"><span>{label}</span><strong>{value}</strong></div>}
function Field({label, children}){return <label className="field"><span>{label}</span>{children}</label>}

function RecipeCard({recipe, nutrition}){
  return <article className="recipe-card">
    <div className="card-head"><div><div className="pills"><span>{recipe.status}</span><span>{recipe.home}</span><span>{recipe.mealType}</span></div><h2>{recipe.name || 'Untitled recipe'}</h2><p>{recipe.description || 'No description added.'}</p></div><aside><b>Serves {recipe.servings}</b><span>{recipe.portionSize}</span><span>{recipe.category}</span><span>{recipe.iddsiLevel}</span></aside></div>
    <div className="cols"><section><h3>Ingredients</h3><ul>{recipe.ingredients.filter(i=>i.name).map(i=><li key={i.id}>{i.amount}{i.unit} {i.name}</li>)}</ul></section><section><h3>Method</h3><p className="pre">{recipe.method || 'No method added.'}</p></section></div>
    <div className="cols three"><section><h3>Nutrition per portion</h3><p>Energy: {r(nutrition.per.kcal,0)} kcal</p><p>Protein: {r(nutrition.per.protein)}g</p><p>Carbs: {r(nutrition.per.carbs)}g</p><p>Fat: {r(nutrition.per.fat)}g</p><p>Saturates: {r(nutrition.per.saturates)}g</p><p>Sugars: {r(nutrition.per.sugars)}g</p><p>Fibre: {r(nutrition.per.fibre)}g</p><p>Salt: {r(nutrition.per.salt)}g</p></section><section><h3>Care notes</h3><p><b>Allergens:</b> {recipe.allergens.join(', ') || 'None selected'}</p><p><b>IDDSI/SALT:</b> {recipe.iddsiNotes}</p><p><b>Support:</b> {recipe.supportNotes}</p></section><section><h3>PECS prompt</h3><p>{recipe.pecsPrompt}</p></section></div>
  </article>
}

function App(){
  const fileRef = useRef(null);
  const csvRef = useRef(null);
  const [tab,setTab] = useState('builder');
  const [recipes,setRecipes] = useState(()=>{try{return JSON.parse(localStorage.getItem('hfhc-recipes-v2')) || [starter()]}catch{return [starter()]}});
  const [currentId,setCurrentId] = useState(recipes[0]?.id);
  const [query,setQuery] = useState('');
  const [matches,setMatches] = useState([]);
  const [activeIng,setActiveIng] = useState(null);
  const [msg,setMsg] = useState('Ready. Recipes save automatically in this browser.');
  const recipe = recipes.find(x=>x.id===currentId) || recipes[0];
  const nutrition = useMemo(()=>calc(recipe),[recipe]);
  useEffect(()=>localStorage.setItem('hfhc-recipes-v2', JSON.stringify(recipes)),[recipes]);

  const updateRecipe = (patch) => setRecipes(rs => rs.map(x => x.id===recipe.id ? {...x,...patch} : x));
  const updateIng = (id, patch) => updateRecipe({ ingredients: recipe.ingredients.map(i => i.id===id ? {...i,...patch} : i)});
  const download = (data, name) => { const blob = new Blob([JSON.stringify(data,null,2)], {type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; a.click(); URL.revokeObjectURL(url); };

  function newRecipe(){ const n={...starter(), id:uid(), name:'New Recipe', description:'', method:'', ingredients:[emptyIngredient()], allergens:[]}; setRecipes([n,...recipes]); setCurrentId(n.id); setMsg('New recipe created.'); }
  function duplicate(){ const copy={...recipe, id:uid(), name:recipe.name+' copy', status:'Draft', ingredients:recipe.ingredients.map(i=>({...i,id:uid()}))}; setRecipes([copy,...recipes]); setCurrentId(copy.id); }
  function del(){ if(recipes.length===1) return setMsg('You need at least one recipe.'); const rest=recipes.filter(x=>x.id!==recipe.id); setRecipes(rest); setCurrentId(rest[0].id); }
  function uploadJson(e){ const f=e.target.files?.[0]; if(!f)return; const reader=new FileReader(); reader.onload=()=>{try{const parsed=JSON.parse(String(reader.result)); const arr=Array.isArray(parsed)?parsed:[parsed]; const clean=arr.map(x=>({...starter(),...x,id:x.id||uid(),ingredients:(x.ingredients||[]).map(i=>({...emptyIngredient(),...i,id:i.id||uid()})),allergens:Array.isArray(x.allergens)?x.allergens:[]})); setRecipes([...clean,...recipes]); setCurrentId(clean[0].id); setMsg(`${clean.length} recipe(s) uploaded.`);}catch{setMsg('Upload failed. Use JSON exported from this app.')}}; reader.readAsText(f); e.target.value=''; }
  function uploadCsv(e){ const f=e.target.files?.[0]; if(!f)return; const reader=new FileReader(); reader.onload=()=>{ const lines=String(reader.result).split(/\r?\n/).filter(Boolean); const ings=lines.slice(1).map(line=>{ const [name,amount,unit,kcal,protein,carbs,fat,saturates,sugars,fibre,salt]=line.split(','); return {...emptyIngredient(), name, amount:num(amount), unit:unit||'g', kcal:num(kcal), protein:num(protein), carbs:num(carbs), fat:num(fat), saturates:num(saturates), sugars:num(sugars), fibre:num(fibre), salt:num(salt), source:'CSV upload'} }); updateRecipe({ingredients:ings}); setMsg(`${ings.length} ingredients uploaded from CSV.`); }; reader.readAsText(f); e.target.value=''; }
  async function lookupIngredient(ing){ setActiveIng(ing.id); setQuery(ing.name); setMsg('Searching Open Food Facts UK products...'); try{const products = await searchOpenFoodFacts(ing.name); setMatches(products); setTab('lookup'); setMsg(products.length ? 'Select the best match.' : 'No match found. Try a brand or barcode.');}catch(err){setMsg(err.message);} }
  async function lookupBarcode(){ if(!query.trim())return; setMsg('Looking up barcode...'); try{const product=await barcodeLookup(query.trim()); setMatches([product]); setMsg('Barcode match found. Select it to apply.');}catch(err){setMsg(err.message);} }
  function useProduct(p){ const id=activeIng || recipe.ingredients[0]?.id; if(!id)return; updateIng(id, applyProduct(recipe.ingredients.find(i=>i.id===id), p)); const tags=(p.allergens_tags||[]).map(x=>x.replace('en:','').replaceAll('-',' ')); const found=ALLERGENS.filter(a=>tags.some(t=>t.toLowerCase().includes(a.toLowerCase().split(' ')[0]))); updateRecipe({allergens:[...new Set([...recipe.allergens,...found])]}); setMsg('Nutrition values applied from Open Food Facts. Please check the match is correct.'); setTab('builder'); }
  function draft(){ updateRecipe({description:`${recipe.name} prepared as a balanced ${recipe.category.toLowerCase()} with clear ingredients, safe preparation steps, allergen checks and nutrition per portion.`, pecsPrompt:`Clear PECS-style image of ${recipe.name}, plated simply, no background clutter.`}); }

  return <div className="app"><header className="hero no-print"><div><small>HFHC Recipe System V1</small><h1>Recipe & Nutrition Builder</h1><p>Save recipes, upload recipes, calculate macros and use online UK-focused product lookups through Open Food Facts.</p></div><div className="actions"><button onClick={newRecipe}><Plus/>New</button><button onClick={duplicate}><Copy/>Duplicate</button><button onClick={()=>download(recipe, `${recipe.name||'recipe'}.json`)}><Download/>Recipe JSON</button><button onClick={()=>download(recipes,'hfhc-recipe-library.json')}><Download/>Library</button><button onClick={()=>fileRef.current.click()}><Upload/>Upload JSON</button><input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={uploadJson}/></div></header>
  <nav className="tabs no-print">{['builder','nutrition','care','lookup','library','export'].map(t=><button className={tab===t?'active':''} onClick={()=>setTab(t)} key={t}>{t}</button>)}</nav><div className="message no-print"><AlertCircle size={16}/>{msg}</div>
  {tab==='builder' && <main className="grid no-print"><section className="panel"><div className="head"><h2>Recipe details</h2><button onClick={draft}><Wand2/>Generate draft text</button></div><div className="form four"><Field label="Recipe name"><input value={recipe.name} onChange={e=>updateRecipe({name:e.target.value})}/></Field><Field label="Home"><select value={recipe.home} onChange={e=>updateRecipe({home:e.target.value})}>{HOMES.map(h=><option key={h}>{h}</option>)}</select></Field><Field label="Serves"><input type="number" value={recipe.servings} onChange={e=>updateRecipe({servings:num(e.target.value)})}/></Field><Field label="Portion size"><input value={recipe.portionSize} onChange={e=>updateRecipe({portionSize:e.target.value})}/></Field><Field label="Meal type"><input value={recipe.mealType} onChange={e=>updateRecipe({mealType:e.target.value})}/></Field><Field label="Category"><input value={recipe.category} onChange={e=>updateRecipe({category:e.target.value})}/></Field><Field label="Status"><select value={recipe.status} onChange={e=>updateRecipe({status:e.target.value})}><option>Draft</option><option>Checked</option><option>Approved</option><option>Saved</option></select></Field><Field label="Dietary aim"><input value={recipe.dietaryAim} onChange={e=>updateRecipe({dietaryAim:e.target.value})}/></Field></div><Field label="Description"><textarea value={recipe.description} onChange={e=>updateRecipe({description:e.target.value})}/></Field><div className="head"><h2>Ingredients</h2><div><button onClick={()=>updateRecipe({ingredients:[...recipe.ingredients,emptyIngredient()]})}><Plus/>Add</button><button onClick={()=>csvRef.current.click()}><Upload/>CSV</button><input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={uploadCsv}/></div></div><div className="ingredients"><div className="ing-head"><span>Ingredient</span><span>Qty</span><span>Kcal</span><span>Prot</span><span>Carbs</span><span>Fat</span><span>Sugar</span><span>Salt</span><span></span></div>{recipe.ingredients.map(i=><div className="ing" key={i.id}><input value={i.name} onChange={e=>updateIng(i.id,{name:e.target.value})}/><div className="qty"><input type="number" value={i.amount} onChange={e=>updateIng(i.id,{amount:num(e.target.value)})}/><input value={i.unit} onChange={e=>updateIng(i.id,{unit:e.target.value})}/></div>{['kcal','protein','carbs','fat','sugars','salt'].map(k=><input key={k} type="number" value={i[k]} onChange={e=>updateIng(i.id,{[k]:num(e.target.value)})}/>)}<div className="row-actions"><button title="Online lookup" onClick={()=>lookupIngredient(i)}><Search size={15}/></button><button className="danger" onClick={()=>updateRecipe({ingredients:recipe.ingredients.filter(x=>x.id!==i.id)})}><Trash2 size={15}/></button></div><small>{i.source}{i.match ? `: ${i.match}` : ''}</small></div>)}</div><Field label="Method"><textarea value={recipe.method} onChange={e=>updateRecipe({method:e.target.value})}/></Field></section><aside className="panel"><h2>Per portion</h2><div className="stats"><Stat label="Energy" value={`${r(nutrition.per.kcal,0)} kcal`}/><Stat label="Protein" value={`${r(nutrition.per.protein)}g`}/><Stat label="Carbs" value={`${r(nutrition.per.carbs)}g`}/><Stat label="Fat" value={`${r(nutrition.per.fat)}g`}/><Stat label="Sugar" value={`${r(nutrition.per.sugars)}g`}/><Stat label="Salt" value={`${r(nutrition.per.salt)}g`}/></div><RecipeCard recipe={recipe} nutrition={nutrition}/></aside></main>}
  {tab==='lookup' && <main className="panel no-print"><h2>Online nutrient lookup</h2><p className="hint">Uses Open Food Facts with a UK country filter. Best for packaged/branded foods. Generic ingredients can still be entered manually or via CSV.</p><div className="lookupbar"><input placeholder="Search ingredient, brand or barcode" value={query} onChange={e=>setQuery(e.target.value)}/><button onClick={async()=>{setMatches(await searchOpenFoodFacts(query));}}><Search/>Search UK products</button><button onClick={lookupBarcode}><Database/>Barcode</button></div><div className="matches">{matches.map((p,idx)=><button className="match" key={p.code||idx} onClick={()=>useProduct(p)}><b>{p.product_name || p.generic_name || 'Unnamed product'}</b><span>{p.brands}</span><small>{r(p.nutriments?.['energy-kcal_100g'] ?? p.nutriments?.['energy-kcal'],0)} kcal · protein {r(p.nutriments?.proteins_100g)}g · carbs {r(p.nutriments?.carbohydrates_100g)}g · fat {r(p.nutriments?.fat_100g)}g · salt {r(p.nutriments?.salt_100g)}g per 100g</small></button>)}</div></main>}
  {tab==='nutrition' && <main className="grid no-print"><section className="panel"><h2>Nutrition per portion</h2><div className="stats big">{Object.entries(nutrition.per).map(([k,v])=><Stat key={k} label={k} value={`${r(v,k==='kcal'?0:1)}${k==='kcal'?' kcal':'g'}`}/>)}</div></section><section className="panel"><h2>Whole recipe</h2><div className="stats big">{Object.entries(nutrition.totals).map(([k,v])=><Stat key={k} label={k} value={`${r(v,k==='kcal'?0:1)}${k==='kcal'?' kcal':'g'}`}/>)}</div></section></main>}
  {tab==='care' && <main className="grid no-print"><section className="panel"><h2>Care mode</h2><Field label="IDDSI level"><select value={recipe.iddsiLevel} onChange={e=>updateRecipe({iddsiLevel:e.target.value})}>{IDDSI.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="IDDSI/SALT notes"><textarea value={recipe.iddsiNotes} onChange={e=>updateRecipe({iddsiNotes:e.target.value})}/></Field><Field label="Support notes"><textarea value={recipe.supportNotes} onChange={e=>updateRecipe({supportNotes:e.target.value})}/></Field><Field label="PECS prompt"><textarea value={recipe.pecsPrompt} onChange={e=>updateRecipe({pecsPrompt:e.target.value})}/></Field></section><section className="panel"><h2>Allergens</h2><div className="allergens">{ALLERGENS.map(a=><button key={a} className={recipe.allergens.includes(a)?'selected':''} onClick={()=>updateRecipe({allergens:recipe.allergens.includes(a)?recipe.allergens.filter(x=>x!==a):[...recipe.allergens,a]})}>{a}</button>)}</div></section></main>}
  {tab==='library' && <main className="panel no-print"><h2>Recipe library</h2><input className="searchbox" placeholder="Search recipes" onChange={e=>setQuery(e.target.value)}/><div className="library">{recipes.filter(x=>x.name.toLowerCase().includes(query.toLowerCase())).map(x=><button key={x.id} className={x.id===recipe.id?'sel':''} onClick={()=>{setCurrentId(x.id);setTab('builder')}}><b>{x.name}</b><span>{x.home} · {x.status}</span><small>{x.ingredients.length} ingredients</small></button>)}</div></main>}
  {tab==='export' && <main className="panel"><div className="head no-print"><h2>Print / export</h2><div><button onClick={()=>window.print()}><Printer/>Print / Save PDF</button><button onClick={()=>download(recipe, `${recipe.name||'recipe'}.json`)}><Download/>JSON</button><button className="danger" onClick={del}>Delete</button></div></div><RecipeCard recipe={recipe} nutrition={nutrition}/></main>}
  </div>
}

createRoot(document.getElementById('root')).render(<App/>);
