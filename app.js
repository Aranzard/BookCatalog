(() => {
  "use strict";
  const cfg=window.BOOKCATALOG_CONFIG||{};
  if(!window.supabase||!cfg.supabaseUrl||!cfg.supabaseKey){document.getElementById("status").textContent="Не удалось подключить Supabase.";return;}
  const client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey);
  const names={books:"Книги",authors:"Авторы",genres:"Жанры",publishers:"Издательства",bindings:"Переплёты"};
  let data={books:[],authors:[],genres:[],publishers:[],bindings:[]},active="books",session=null,editing=null,sortKey=null,sortDirection=1;
  const $=id=>document.getElementById(id),status=$("status"),tbody=$("data-body"),dialog=$("edit-dialog"),fields=$("edit-fields"),form=$("edit-form");
  function message(s,error=false){status.textContent=s;status.className="status"+(error?" status-error":"");}
  function isEditor(){return session?.user?.app_metadata?.role==="editor";}
  async function load(){
    try{
      const [books,authors,genres,publishers,bindings]=await Promise.all([
        client.from("books").select("id,title,year,price,author_id,genre_id,publisher_id,binding_id,is_hardcover,authors(name),genres(name),publishers(name)").order("id"),
        client.from("authors").select("id,name").order("name"),
        client.from("genres").select("id,name").order("name"),
        client.from("publishers").select("id,name").order("name"),
        client.from("bindings").select("id,name").order("id")
      ]);
      for(const r of [books,authors,genres,publishers,bindings])if(r.error)throw r.error;
      data={books:books.data.map(b=>({...b,author:b.authors?.name??null,genre:b.genres?.name??null,publisher:b.publishers?.name??null})),authors:authors.data,genres:genres.data,publishers:publishers.data,bindings:bindings.data};
      render();message("Каталог загружен из TatNet Supabase.");
    }catch(e){message("Ошибка загрузки: "+(e.message||"проверьте подключение и политики доступа."),true);}
  }
  function tabs(){document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===active));}
  function cell(row,value,cls=""){const td=document.createElement("td");td.textContent=value??"—";if(cls)td.className=cls;row.append(td);return td;}
  function action(parent,label,fn,danger=false){const b=document.createElement("button");b.className="text-button"+(danger?" text-danger":"");b.textContent=label;b.type="button";b.onclick=fn;parent.append(b);}
  async function remove(item){
    if(!confirm("Удалить запись «"+(active==="books"?item.title:item.name)+"»?"))return;
    const {error}=await client.from(active).delete().eq("id",item.id);
    if(error){message(error.message,true);return;}await load();message("Запись удалена.");
  }
  function inputField(label,key,value,type="text",required=false){
    const wrap=document.createElement("label");wrap.textContent=label;const input=document.createElement("input");
    input.name=key;input.type=type;input.value=value??"";input.required=required;
    if(type==="number"){input.step=key==="price"?"0.01":"1";if(key==="year"){input.min="1";input.max="3000";}if(key==="price")input.min="0";}
    wrap.append(input);fields.append(wrap);
  }
  function selectField(label,key,collection,selected){
    const wrap=document.createElement("label");wrap.textContent=label;const s=document.createElement("select");s.name=key;
    const empty=document.createElement("option");empty.value="";empty.textContent="Не указано";s.append(empty);
    for(const item of data[collection]){const o=document.createElement("option");o.value=item.id;o.textContent=item.name;o.selected=Number(selected)===item.id;s.append(o);}
    wrap.append(s);fields.append(wrap);
  }
  function render(){
    tabs();$("section-title").textContent=names[active];tbody.replaceChildren();
    const columns=active==="books"?[{label:"ID",key:"id"},{label:"Название",key:"title"},{label:"Автор",key:"author"},{label:"Год",key:"year"},{label:"Цена",key:"price"},{label:"Жанр",key:"genre"},{label:"Издательство",key:"publisher"},{label:"Переплёт",key:"is_hardcover"}]:[{label:"ID",key:"id"},{label:names[active].replace(/и$/,""),key:"name"}];
    const head=$("table-head");head.replaceChildren();
    for(const c of columns){const th=document.createElement("th");th.textContent=c.label+(sortKey===c.key?(sortDirection===1?" ▲":" ▼"):"");th.className="sortable";th.tabIndex=0;
      const sort=()=>{if(sortKey===c.key)sortDirection*=-1;else{sortKey=c.key;sortDirection=1;}render();};
      th.onclick=sort;th.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();sort();}};head.append(th);}
    if(isEditor()&&active!=="bindings"){const th=document.createElement("th");th.className="actions-cell";head.append(th);}
    const rows=data[active]||[];$("count").textContent=rows.length+" записей";
    $("add-button").textContent=active==="bindings"?"Только просмотр":isEditor()?"Добавить запись":"Войти";
    $("add-button").disabled=active==="bindings";$("signout-button").hidden=!isEditor();$("search").placeholder="Поиск: "+names[active].toLocaleLowerCase("ru");
    const q=$("search").value.trim().toLocaleLowerCase("ru");
    const filtered=rows.filter(x=>Object.values(x).some(v=>String(v??"").toLocaleLowerCase("ru").includes(q)));
    if(sortKey)filtered.sort((a,b)=>{const av=a[sortKey],bv=b[sortKey];if(av==null||av==="")return bv==null||bv===""?0:1;if(bv==null||bv==="")return -1;const an=Number(av),bn=Number(bv);const cmp=Number.isFinite(an)&&Number.isFinite(bn)?an-bn:String(av).localeCompare(String(bv),"ru",{numeric:true,sensitivity:"base"});return cmp*sortDirection;});
    if(!filtered.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=columns.length+(isEditor()&&active!=="bindings"?1:0);td.className="empty";td.textContent="Записей не найдено.";tr.append(td);tbody.append(tr);return;}
    for(const x of filtered){const tr=document.createElement("tr");
      if(active==="books"){cell(tr,x.id,"id-cell");cell(tr,x.title,"title-cell");cell(tr,x.author);cell(tr,x.year);cell(tr,x.price);cell(tr,x.genre);cell(tr,x.publisher);cell(tr,x.is_hardcover===1?"Твёрдый":x.is_hardcover===0?"Мягкий":"—");}
      else{cell(tr,x.id,"id-cell");cell(tr,x.name,"title-cell");}
      if(isEditor()&&active!=="bindings"){const td=cell(tr,"","actions-cell");action(td,"Изменить",()=>openEditor(x));action(td,"Удалить",()=>remove(x),true);}
      tr.querySelectorAll("td").forEach((td,i)=>td.dataset.label=td.classList.contains("actions-cell")?"Действия":(columns[i]?.label||""));tbody.append(tr);
    }
  }
  function openEditor(item=null){
    if(!isEditor()){$("login-error").hidden=true;$("login-dialog").showModal();return;}
    editing=item?.id??null;fields.replaceChildren();$("dialog-title").textContent=(item?"Редактировать: ":"Добавить: ")+names[active].toLocaleLowerCase("ru");
    if(active==="books"){
      inputField("Название","title",item?.title,"text",true);inputField("Год издания","year",item?.year??new Date().getFullYear(),"number",true);
      inputField("Цена","price",item?.price??"","number");inputField("Автор","author",item?.author??"","text",true);inputField("Жанр","genre",item?.genre??"");
      selectField("Издательство","publisher_id","publishers",item?.publisher_id);selectField("Переплёт","binding_id","bindings",item?.binding_id);
      const wrap=document.createElement("label");wrap.className="checkbox-field";wrap.textContent="Твёрдый переплёт";const check=document.createElement("input");check.type="checkbox";check.name="is_hardcover";check.checked=item?.is_hardcover===1;wrap.append(check);fields.append(wrap);
    }else inputField("Название","name",item?.name,"text",true);
    dialog.showModal();
  }
  async function findOrCreate(table,name){
    const clean=name.trim();let r=await client.from(table).select("id").eq("name",clean).maybeSingle();if(r.error)throw r.error;if(r.data)return r.data.id;
    r=await client.from(table).insert({name:clean}).select("id").single();if(r.error)throw r.error;return r.data.id;
  }
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(!isEditor()){message("Войдите в аккаунт редактора.",true);return;}
    const fd=new FormData(form);let payload,table=active;
    try{
      if(active==="books"){
        const author_id=await findOrCreate("authors",fd.get("author")),genre=fd.get("genre").trim();
        const genre_id=genre?await findOrCreate("genres",genre):null;
        payload={title:fd.get("title").trim(),year:Number(fd.get("year")),price:fd.get("price")===""?null:Number(fd.get("price")),author_id,genre_id,
          publisher_id:fd.get("publisher_id")?Number(fd.get("publisher_id")):null,binding_id:fd.get("binding_id")?Number(fd.get("binding_id")):null,is_hardcover:fd.get("is_hardcover")==="on"?1:0};
      }else payload={name:fd.get("name").trim()};
      const result=editing===null?await client.from(table).insert(payload):await client.from(table).update(payload).eq("id",editing);
      if(result.error)throw result.error;dialog.close();await load();message("Изменения сохранены.");
    }catch(err){message(err.message||"Не удалось сохранить запись.",true);}
  });
  document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{active=b.dataset.tab;sortKey=null;sortDirection=1;$("search").value="";render();}));
  $("add-button").onclick=()=>{if(active==="bindings")return;isEditor()?openEditor():($("login-error").hidden=true,$("login-dialog").showModal());};
  $("login-form").addEventListener("submit",async e=>{
    e.preventDefault();$("login-error").hidden=true;
    const login=$("login-username").value.trim(),email=login==="0"?"0@book.catalog":login,password=$("login-password").value;
    const {data:result,error}=await client.auth.signInWithPassword({email,password});
    if(error||!result.session){$("login-error").textContent="Не удалось войти. Проверьте логин и пароль."; $("login-error").hidden=false;return;} if(result.session.user?.app_metadata?.role!=="editor"){await client.auth.signOut();session=null;$("login-error").textContent="У аккаунта нет прав редактора."; $("login-error").hidden=false;return;}
    session=result.session;$("login-dialog").close();$("login-password").value="";render();message("Вход выполнен.");
  });
  $("cancel-edit").onclick=()=>dialog.close();$("cancel-login").onclick=()=>$("login-dialog").close();
  $("search").addEventListener("input",render);
  $("signout-button").addEventListener("click",async()=>{const {error}=await client.auth.signOut();if(error)message(error.message,true);else message("Вы вышли из аккаунта.");});
  client.auth.onAuthStateChange((_event,newSession)=>{session=newSession;render();});
  client.auth.getSession().then(({data:result})=>{session=result.session;render();});
  load();
})();