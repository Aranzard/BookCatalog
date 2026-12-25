const ALLOWED_ORIGIN = "https://aranzard.github.io";
const LOGIN_NAME = "0";
const TABLES = { authors:"authors", genres:"genres", publishers:"publishers", bindings:"bindings" };
Deno.serve(async (request: Request) => {
 const origin=request.headers.get("Origin")||"";
 if(request.method==="OPTIONS")return origin===ALLOWED_ORIGIN?new Response(null,{headers:cors()}):new Response(null,{status:403});
 if(origin!==ALLOWED_ORIGIN)return json({error:"Origin is not allowed."},403);
 const url=new URL(request.url),path=url.pathname.replace(/\/$/,"")||"/";
 if(path==="/auth"&&request.method==="POST"){
  let c;try{c=await request.json()}catch{return json({error:"Некорректный запрос."},400)}
  if(!Deno.env.get("WRITE_PASSWORD")||c.username!==LOGIN_NAME||c.password!==Deno.env.get("WRITE_PASSWORD"))return json({error:"Неверный пользователь или пароль."},401);
  return json({ok:true});
 }
 const base=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!base||!key)return json({error:"Серверная конфигурация базы не задана."},500);
 const db=async(table:string,method="GET",query="",body?:unknown)=>{
  const headers:Record<string,string>={apikey:key,Authorization:`Bearer ${key}`,Accept:"application/json"};
  if(body!==undefined){headers["Content-Type"]="application/json";headers["Prefer"]="return=representation";}
  const r=await fetch(`${base}/rest/v1/${table}${query?"?"+query:""}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  const t=await r.text();if(!r.ok)throw new Error(`DB ${r.status}: ${t.slice(0,200)}`);return t?JSON.parse(t):null;
 };
 if(path==="/catalog"&&request.method==="GET"){
  try{
   const [books,authors,genres,publishers,bindings]=await Promise.all([
    db("books","GET","select=id,title,year,price,author_id,genre_id,publisher_id,binding_id,is_hardcover,authors(name),genres(name),publishers(name)&order=id.asc"),
    db("authors","GET","select=id,name&order=name.asc"),db("genres","GET","select=id,name&order=name.asc"),
    db("publishers","GET","select=id,name&order=name.asc"),db("bindings","GET","select=id,name&order=id.asc")]);
   return json({books:books.map((b:any)=>({...b,author:b.authors?.name??null,genre:b.genres?.name??null,publisher:b.publishers?.name??null})),authors,genres,publishers,bindings},200,{"Cache-Control":"no-store"});
  }catch{return json({error:"Не удалось загрузить данные базы."},500)}
 }
 if(!["POST","PUT","DELETE"].includes(request.method))return json({error:"Not found."},404);
 if(!Deno.env.get("WRITE_PASSWORD")||request.headers.get("X-Write-Password")!==Deno.env.get("WRITE_PASSWORD"))return json({error:"Требуется авторизация."},401);
 try{
  if(path==="/books"&&request.method==="POST"){
   const v=await request.json();if(!validBook(v))return json({error:"Проверьте название, год, цену и автора."},400);
   const author_id=await findOrCreate("authors",v.author,db),genre_id=v.genre?await findOrCreate("genres",v.genre,db):null;
   const a=await db("books","POST","",{title:v.title.trim(),year:v.year,price:v.price??null,author_id,genre_id,publisher_id:v.publisher_id??null,binding_id:v.binding_id??null,is_hardcover:v.is_hardcover??null});
   return json({ok:true,id:a?.[0]?.id});
  }
  const bm=path.match(/^\/books\/(\d+)$/);
  if(bm){const id=Number(bm[1]);if(request.method==="DELETE"){await db("books","DELETE",`id=eq.${id}`);return json({ok:true})}
   const v=await request.json();if(!validBook(v))return json({error:"Проверьте название, год, цену и автора."},400);
   const author_id=await findOrCreate("authors",v.author,db),genre_id=v.genre?await findOrCreate("genres",v.genre,db):null;
   await db("books","PATCH",`id=eq.${id}`,{title:v.title.trim(),year:v.year,price:v.price??null,author_id,genre_id,publisher_id:v.publisher_id??null,binding_id:v.binding_id??null,is_hardcover:v.is_hardcover??null});return json({ok:true});
  }
  const m=path.match(/^\/(authors|genres|publishers|bindings)(?:\/(\d+))?$/);
  if(m){const table=TABLES[m[1]],id=m[2];
   if(request.method==="POST"&&!id){const v=await request.json();if(!validName(v.name))return json({error:"Введите название."},400);const a=await db(table,"POST","",{name:v.name.trim()});return json({ok:true,id:a?.[0]?.id})}
   if(id){if(request.method==="DELETE"){await db(table,"DELETE",`id=eq.${Number(id)}`);return json({ok:true})}
    if(request.method==="PUT"){const v=await request.json();if(!validName(v.name))return json({error:"Введите название."},400);await db(table,"PATCH",`id=eq.${Number(id)}`,{name:v.name.trim()});return json({ok:true})}}
  }
  return json({error:"Неизвестный адрес или операция."},404);
 }catch(e){const s=String(e?.message||"");if(s.includes("23503")||s.includes("foreign key"))return json({error:"Нельзя удалить запись: она используется в книгах."},409);if(s.includes("23505")||s.includes("duplicate key"))return json({error:"Такая запись уже существует."},409);return json({error:"Не удалось выполнить операцию в базе данных."},500)}
});
async function findOrCreate(t:string,v:string,db:any){const n=v.trim(),found=await db(t,"GET",`select=id&name=eq.${encodeURIComponent(n)}&limit=1`);if(found.length)return found[0].id;return (await db(t,"POST","",{name:n}))[0].id}
function validName(n:unknown){return typeof n==="string"&&n.trim().length>0&&n.trim().length<=160}
function validBook(v:any){return v&&typeof v.title==="string"&&v.title.trim()&&v.title.length<=200&&Number.isInteger(v.year)&&v.year>=1&&v.year<=3000&&(v.price==null||(typeof v.price==="number"&&Number.isFinite(v.price)&&v.price>=0))&&validName(v.author)&&(v.genre==null||v.genre===""||validName(v.genre))&&(v.publisher_id==null||(Number.isInteger(v.publisher_id)&&v.publisher_id>0))&&(v.binding_id==null||(Number.isInteger(v.binding_id)&&v.binding_id>0))&&(v.is_hardcover==null||v.is_hardcover===0||v.is_hardcover===1)}
function cors(){return {"Access-Control-Allow-Origin":ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Write-Password","Vary":"Origin"}}
function json(d:unknown,s=200,x:Record<string,string>={}){return new Response(JSON.stringify(d),{status:s,headers:{"Content-Type":"application/json; charset=utf-8",...cors(),...x}})}
