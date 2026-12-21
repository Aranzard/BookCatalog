(() => {
  "use strict";
  const API=(window.BOOKCATALOG_CONFIG?.apiBase||"").replace(/\/$/,"");
  const names={books:"Книги",authors:"Авторы",genres:"Жанры",publishers:"Издательства",bindings:"Переплёты"};
  let data={books:[],authors:[],genres:[],publishers:[],bindings:[]}, active="books", password=null, editing=null, sortKey=null, sortDirection=1;
  const $=id=>document.getElementById(id);
  const status=$("status"), tbody=$("data-body"), dialog=$("edit-dialog"), fields=$("edit-fields"), form=$("edit-form");
  function message(s,error=false){status.textContent=s;status.className="status"+(error?" status-error":"");}
  async function api(path,method="GET",body=null){
    const headers={}; if(body!==null) headers["Content-Type"]="application/json";
    if(password) headers["X-Write-Password"]=password;
    const r=await fetch(API+path,{method,headers,body:body===null?undefined:JSON.stringify(body),cache:"no-store"});
    const result=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(result.error||("HTTP "+r.status));
    return result;
  }
  async function load(){
    try{data=await api("/catalog"); render(); message("Данные загружены из Cloudflare D1.");}
    catch(e){message("Ошибка загрузки: "+e.message,true);}
  }
  function tabs(){
    document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===active));
  }
  function cell(row,value,cls=""){const td=document.createElement("td");td.textContent=value??"—";if(cls)td.className=cls;row.append(td);return td;}
  function action(parent,label,fn,danger=false){const b=document.createElement("button");b.className="text-button"+(danger?" text-danger":"");b.textContent=label;b.type="button";b.onclick=fn;parent.append(b);}
  async function remove(item){const label=active==="books"?item.title:item.name;if(!confirm("Удалить запись «"+label+"»?"))return;try{await api("/"+active+"/"+item.id,"DELETE");await load();message("Запись удалена.");}catch(e){message(e.message,true);}}
  function selectField(label,key,collection,selected){
    const wrap=document.createElement("label");wrap.textContent=label;
    const s=document.createElement("select");s.name=key;
    const empty=document.createElement("option");empty.value="";empty.textContent="Не указано";s.append(empty);
    for(const item of data[collection]){const o=document.createElement("option");o.value=item.id;o.textContent=item.name;o.selected=Number(selected)===item.id;s.append(o);}
    wrap.append(s);fields.append(wrap);
  }
  function inputField(label,key,value,type="text",required=false){
    const wrap=document.createElement("label");wrap.textContent=label;
    const input=document.createElement("input");input.name=key;input.type=type;input.value=value??"";input.required=required;
    if(type==="number"){input.step=key==="price"?"0.01":"1";if(key==="year"){input.min="1";input.max="3000";}if(key==="price")input.min="0";}
    wrap.append(input);fields.append(wrap);
  }
  function render(){
    tabs(); $("section-title").textContent=names[active]; tbody.replaceChildren();
    const columns=active==="books"
      ? [{label:"ID",key:"id"},{label:"Название",key:"title"},{label:"Автор",key:"author"},{label:"Год",key:"year"},{label:"Цена",key:"price"},{label:"Жанр",key:"genre"},{label:"Издательство",key:"publisher"},{label:"Переплёт",key:"is_hardcover"}]
      : active==="bindings"?[{label:"ID",key:"id"},{label:"Переплёт",key:"name"}]:[{label:"ID",key:"id"},{label:({authors:"Автор",genres:"Жанр",publishers:"Издательство"})[active],key:"name"}];
    const head=$("table-head"); head.replaceChildren();
    for(const column of columns){
      const th=document.createElement("th");
      th.textContent=column.label+(sortKey===column.key?(sortDirection===1?" ▲":" ▼"):"");
      th.className="sortable";th.tabIndex=0;th.setAttribute("role","button");th.setAttribute("aria-label","Сортировать по столбцу "+column.label);
      const sort=()=>{if(sortKey===column.key)sortDirection*=-1;else{sortKey=column.key;sortDirection=1;}render();};
      th.addEventListener("click",sort);th.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();sort();}});
      head.append(th);
    }
    if(password&&active!=="bindings"){const th=document.createElement("th");th.className="actions-cell";head.append(th);}
    const rows=data[active]||[];
    $("count").textContent=rows.length+" записей";
    $("add-button").textContent=active==="bindings"?"Только просмотр":password?(active==="books"?"Добавить книгу":"Добавить запись"):"Авторизация";
    $("add-button").disabled=active==="bindings";
    $("search").placeholder="Поиск: "+names[active].toLocaleLowerCase("ru");
    const q=$("search").value.trim().toLocaleLowerCase("ru");
    const filtered=rows.filter(x=>Object.values(x).some(v=>String(v??"").toLocaleLowerCase("ru").includes(q)));
    if(sortKey){
      filtered.sort((a,b)=>{
        const av=a[sortKey],bv=b[sortKey];
        if(av==null||av==="")return bv==null||bv==""?0:1;
        if(bv==null||bv==="")return -1;
        const an=typeof av==="number"?av:Number(av),bn=typeof bv==="number"?bv:Number(bv);
        const cmp=Number.isFinite(an)&&Number.isFinite(bn)?an-bn:String(av).localeCompare(String(bv),"ru",{numeric:true,sensitivity:"base"});
        return cmp*sortDirection;
      });
    }
    if(!filtered.length){const tr=document.createElement("tr");const td=document.createElement("td");td.colSpan=(active==="books"?8:2)+(password&&active!=="bindings"?1:0);td.className="empty";td.textContent="Записей не найдено.";tr.append(td);tbody.append(tr);return;}
    for(const x of filtered){
      const tr=document.createElement("tr");
      if(active==="books"){
        cell(tr,x.id,"id-cell");cell(tr,x.title,"title-cell");cell(tr,x.author);cell(tr,x.year);cell(tr,x.price);cell(tr,x.genre);cell(tr,x.publisher);cell(tr,x.is_hardcover===1?"Твёрдый":x.is_hardcover===0?"Мягкий":"—");if(password){const td=cell(tr,"","actions-cell");action(td,"Изменить",()=>openEditor(x));action(td,"Удалить",()=>remove(x),true);}
      }else{cell(tr,x.id,"id-cell");cell(tr,x.name,"title-cell");if(password&&active!=="bindings"){const td=cell(tr,"","actions-cell");action(td,"Изменить",()=>openEditor(x));action(td,"Удалить",()=>remove(x),true);}}
      tr.querySelectorAll("td").forEach((td, index) => { td.dataset.label = td.classList.contains("actions-cell") ? "Действия" : (columns[index]?.label || ""); });
      tbody.append(tr);
    }
  }
  function openEditor(item=null){
    if(!password){$("login-error").hidden=true;$("login-dialog").showModal();return;}
    editing=item?.id??null; fields.replaceChildren();
    $("dialog-title").textContent=(item?"Редактировать: ":"Добавить: ")+names[active].toLocaleLowerCase("ru");
    if(active==="books"){
      inputField("Название","title",item?.title,"text",true);
      inputField("Год издания","year",item?.year??new Date().getFullYear(),"number",true);
      inputField("Цена","price",item?.price??"","number");
      inputField("Автор","author",item?.author??"", "text",true);
      inputField("Жанр","genre",item?.genre??"");
      selectField("Издательство","publisher_id","publishers",item?.publisher_id);
      const wrap=document.createElement("label");wrap.className="checkbox-field";wrap.textContent="Твёрдый переплёт";const check=document.createElement("input");check.type="checkbox";check.name="is_hardcover";check.checked=item?.is_hardcover===1;wrap.append(check);fields.append(wrap);
    }else inputField("Название","name",item?.name,"text",true);
    dialog.showModal();
  }
  function valueOf(fd,key){const v=fd.get(key);return v===""?null:v;}
  form.addEventListener("submit",async e=>{
    e.preventDefault();const fd=new FormData(form);
    try{
      let payload,path,method;
      if(active==="books"){
        payload={title:fd.get("title").trim(),year:Number(fd.get("year")),price:fd.get("price")===""?null:Number(fd.get("price")),
          author:fd.get("author").trim(),genre:fd.get("genre").trim()||null,
          publisher_id:valueOf(fd,"publisher_id")===null?null:Number(valueOf(fd,"publisher_id")),
          is_hardcover:fd.get("is_hardcover")==="on"?1:0};
      }else payload={name:fd.get("name").trim()};
      path="/"+active+(editing!==null?"/"+editing:"");method=editing===null?"POST":"PUT";
      await api(path,method,payload);dialog.close();await load();message("Изменения сохранены.");
    }catch(err){message(err.message,true);}
  });
  document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{active=b.dataset.tab;sortKey=null;sortDirection=1;$("search").value="";render();}));
  $("add-button").onclick=()=>{if(active==="bindings")return;password?openEditor():($("login-error").hidden=true,$("login-dialog").showModal());};
  $("login-form").addEventListener("submit",async e=>{
    e.preventDefault();$("login-error").hidden=true;
    try{const u=$("login-username").value.trim(),p=$("login-password").value;
      const r=await fetch(API+"/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:u,password:p})});
      if(!r.ok)throw new Error();password=p;$("login-dialog").close();$("login-password").value="";render();message("Авторизация выполнена.");
    }catch{$("login-error").textContent="Неверный пользователь или пароль.";$("login-error").hidden=false;}
  });
  $("search").addEventListener("input",render);
  $("cancel-edit").onclick=()=> $("edit-dialog").close();
  $("cancel-login").onclick=()=> $("login-dialog").close();
  load();
})();