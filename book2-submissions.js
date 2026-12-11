// Independent submission controller for Book 2. Uses its own Firebase project.
const firebaseConfig = {
 apiKey:"AIzaSyCvQR3EC-F3gzcYdzUuLPBUIlIjKG6G12I",
 authDomain:"interactive-workshop-2026.firebaseapp.com",
 projectId:"interactive-workshop-2026",
 storageBucket:"interactive-workshop-2026.firebasestorage.app",
 messagingSenderId:"227441505134",
 appId:"1:227441505134:web:8a4a00c6b816824ddcc77f"
};
const $=id=>document.getElementById(id);
const COLL="interactive_submissions_v1",PREFIX="act26__",CHUNK=240000,MAX=18*1024*1024;
let fire,db,uid="",ready=false,busy=false,entries=[],own=null,viewUrl=null,initialized=false;
function note(msg,type=""){const el=$("b2Status");el.textContent=msg;el.dataset.state=type;}
function buttons(){const btn=$("b2Submit");btn.disabled=!ready||busy;btn.textContent=busy?"מעלה פעילות…":own?"עדכון הפעילות שלי":"פרסום הפעילות";}
function toggleKind(){const link=$("b2Kind").value==="link";$("b2FileWrap").hidden=link;$("b2LinkWrap").hidden=!link;}
$("b2Kind").addEventListener("change",toggleKind);toggleKind();

function setFileLabel(filename,state=""){
 const box=$("b2FileName");
 if(!box)return;
 box.dataset.state=state;
 box.textContent=filename?(state==="uploaded"?"✓ קובץ שהוגש: ":state==="chosen"?"✓ נבחר קובץ: ":"קובץ בהגשה: ")+filename:"טרם נבחר קובץ";
}
$("b2PickFile").addEventListener("click",()=>$("b2File").click());
$("b2File").addEventListener("change",()=>{
 const file=$("b2File").files[0];
 if(file)setFileLabel(file.name,"chosen");
 else setFileLabel(own?.kind==="file"?own.filename:"",own?.kind==="file"?"uploaded":"");
});

const doc=()=>fire.doc(db,COLL,PREFIX+uid);
const part=(id,p)=>fire.doc(db,COLL,id,"files",p);
const urlCheck=s=>{const u=new URL(s);if(!["https:","http:"].includes(u.protocol))throw Error("כתובת הקישור חייבת להתחיל ב־https://");return u.href};
const fileBase64=f=>new Promise((ok,fail)=>{const r=new FileReader();r.onerror=()=>fail(Error("לא ניתן לקרוא את הקובץ"));r.onload=()=>ok(String(r.result).split(",")[1]);r.readAsDataURL(f)});
function rememberName(name){try{localStorage.setItem("book2_teacher",name)}catch(e){}}
function savedName(){try{return localStorage.getItem("book2_teacher")||""}catch(e){return ""}}
function fillOwn(r){
 $("b2Teacher").value=r?.teacher||savedName();$("b2Title").value=r?.title||"";
 $("b2Description").value=r?.description||"";$("b2Topic").value=r?.topic||"פונקציות";
 $("b2Kind").value=r?.kind==="link"?"link":"file";$("b2Link").value=r?.url||"";toggleKind();
 setFileLabel(r?.kind==="file"?r.filename:"",r?.kind==="file"?"uploaded":"");
}
function render(){
 const host=$("b2Works");host.replaceChildren();
 const sorted=entries.filter(r=>r.status==="published").sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 $("b2Count").textContent=String(sorted.length);
 if(!sorted.length){const blank=document.createElement("p");blank.className="b2-blank";blank.textContent="עדיין לא פורסמו פעילויות. אתם יכולים להיות הראשונים!";host.append(blank);return;}
 for(const r of sorted){
   const el=document.createElement("article");el.className="b2-work";
   const title=document.createElement("h4");title.textContent=r.title||"פעילות ללא כותרת";
   const meta=document.createElement("small");meta.textContent=(r.teacher||"מורה")+" · "+(r.topic||"נושא חופשי")+(r.uid===uid?" · ההגשה שלי":"");
   const desc=document.createElement("p");desc.textContent=r.description||"";
   const actions=document.createElement("div");actions.className="b2-actions";
   const open=document.createElement("button");open.type="button";open.textContent=r.kind==="link"?"פתיחת קישור":"התנסות בפעילות";open.addEventListener("click",()=>openWork(r));actions.append(open);
   if(r.kind==="file"){const dl=document.createElement("button");dl.type="button";dl.textContent="הורדת HTML";dl.addEventListener("click",()=>downloadWork(r));actions.append(dl);}
   if(r.uid===uid){const del=document.createElement("button");del.type="button";del.className="danger";del.textContent="מחיקה";del.addEventListener("click",()=>removeWork(r));actions.append(del);}
   el.append(title,meta,desc,actions);host.append(el);
 }
}
async function fetchBlob(r){
 if(!r.version||!r.parts)throw Error("קובץ חסר");
 let encoded="";
 for(let i=0;i<r.parts;i+=12){
   const snaps=await Promise.all(Array.from({length:Math.min(12,r.parts-i)},(_,j)=>fire.getDocFromServer(part(r.id,r.version+"-"+(i+j)))));
   if(snaps.some(s=>!s.exists()))throw Error("חסרים חלקים של הקובץ");
   encoded+=snaps.map(s=>s.data().data).join("");
 }
 const raw=atob(encoded),buf=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)buf[i]=raw.charCodeAt(i);
 return new Blob([buf],{type:"text/html"});
}
function closePreview(){
 $("b2PreviewFrame").src="about:blank";
 if(viewUrl){URL.revokeObjectURL(viewUrl);viewUrl=null;}
}
$("b2PreviewClose").addEventListener("click",()=>$("b2Preview").close());
$("b2Preview").addEventListener("close",closePreview);
async function openWork(r){
 try{
  if(r.kind==="link"){window.open(urlCheck(r.url),"_blank","noopener,noreferrer");return;}
  note("פותח פעילות…");const blob=await fetchBlob(r);
  if(viewUrl)URL.revokeObjectURL(viewUrl);viewUrl=URL.createObjectURL(blob);
  $("b2PreviewTitle").textContent=r.title||"הפעילות";
  $("b2PreviewFrame").src=viewUrl;$("b2Preview").showModal();note("הפעילות נפתחה","ok");
 }catch(e){note("לא ניתן לפתוח: "+e.message,"error");}
}
async function downloadWork(r){
 try{
  note("מכין קובץ…");const blob=await fetchBlob(r),href=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=href;a.download=r.filename||"interactive-activity.html";document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),20000);note("הקובץ מוכן","ok");
 }catch(e){note("ההורדה נכשלה: "+e.message,"error");}
}
async function removeParts(r){
 if(r.kind!=="file"||!r.version||!r.parts)return;
 for(let i=0;i<r.parts;i+=8){
  const batch=fire.writeBatch(db);
  for(let j=i;j<Math.min(i+8,r.parts);j++)batch.delete(part(r.id,r.version+"-"+j));
  await batch.commit();
 }
}
async function removeWork(r){
 if(!ready||busy||r.uid!==uid||!confirm("למחוק את ההגשה שלך?"))return;
 busy=true;buttons();
 try{
  await removeParts(r);await fire.deleteDoc(doc());note("ההגשה נמחקה","ok");own=null;setFileLabel("","");buttons();
 }catch(e){note("מחיקה נכשלה: "+e.message,"error");}
 finally{busy=false;buttons();}
}
$("b2Form").addEventListener("submit",async e=>{
 e.preventDefault();if(!ready||busy)return;
 const teacher=$("b2Teacher").value.trim(),title=$("b2Title").value.trim(),topic=$("b2Topic").value,
 description=$("b2Description").value.trim(),kind=$("b2Kind").value;
 if(teacher.length<2||title.length<3){note("יש למלא שם מורה ושם פעילות","error");return;}
 let file,url="",base64="";
 if(kind==="file"){
  file=$("b2File").files[0];
  if(!file||!/\.html?$/i.test(file.name)){note("יש לבחור קובץ HTML","error");return;}
  if(file.size>MAX){note("הקובץ גדול מ־18MB","error");return;}
  try{base64=await fileBase64(file);}catch(error){note(error.message,"error");return;}
 }else{try{url=urlCheck($("b2Link").value.trim());}catch(error){note("כתובת קישור לא תקינה","error");return;}}
 const original=own?{...own}:null,now=Date.now(),createdAt=original?.createdAt||now;
 const payload={uid,teacher,title,topic,description,kind,url,filename:kind==="file"?file.name.slice(0,220):"",status:"published",version:"",parts:0,createdAt,updatedAt:now};
 busy=true;buttons();rememberName(teacher);
 try{
  if(kind==="file"){
   const version=crypto.randomUUID?crypto.randomUUID():String(now);
   const count=Math.ceil(base64.length/CHUNK);
   if(count>117)throw Error("הקובץ גדול מדי למאגר");
   if(!original)await fire.setDoc(doc(),{...payload,status:"uploading"});
   for(let i=0;i<count;i+=8){
    const batch=fire.writeBatch(db);
    for(let j=i;j<Math.min(i+8,count);j++)batch.set(part(PREFIX+uid,version+"-"+j),{data:base64.slice(j*CHUNK,(j+1)*CHUNK)});
    await batch.commit();note("מעלה את הקובץ… "+Math.round(Math.min(1,(i+8)/count)*90)+"%");
   }
   payload.version=version;payload.parts=count;
  }
  await fire.setDoc(doc(),payload);
  if(original?.kind==="file"&&original.version&&original.parts)await removeParts(original).catch(err=>console.warn("Old content cleanup",err));
  $("b2File").value="";setFileLabel(kind==="file"?payload.filename:"",kind==="file"?"uploaded":"");note("✓ הפעילות פורסמה! כל המורים יכולים לצפות בה.","ok");
 }catch(error){note("ההגשה נכשלה: "+(error.code==="permission-denied"?"יש לפרסם הרשאות Firestore לפרויקט ספר 2.":error.message),"error");}
 finally{busy=false;buttons();}
});
async function connect(){
 try{
  const base="https://www.gstatic.com/firebasejs/10.14.1/";
  const [apps,authMod,fireMod]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-firestore.js")]);
  const app=apps.initializeApp(firebaseConfig,"book2Interactive");const auth=authMod.getAuth(app);
  await auth.authStateReady();uid=(auth.currentUser||(await authMod.signInAnonymously(auth)).user).uid;
  fire=fireMod;db=fire.getFirestore(app);
  fire.onSnapshot(fire.collection(db,COLL),{includeMetadataChanges:true},snapshot=>{
   const before=own;entries=snapshot.docs.map(d=>({id:d.id,...d.data()}));
   own=entries.find(r=>r.uid===uid)||null;ready=!snapshot.metadata.fromCache;
   if(ready){if(!initialized){fillOwn(own);initialized=true;}note("מחובר למערכת ההגשות של ספר 2","ok");}
   else note("מתחבר למסד הנתונים של ספר 2…");
   buttons();render();
  },error=>{ready=false;buttons();note("שגיאה בחיבור ל־Firestore של ספר 2: "+(error.code||error.message),"error");});
 }catch(error){ready=false;buttons();note("לא ניתן להתחבר. ודאו ש־Anonymous פעיל ב־Authentication. "+(error.code||error.message),"error");}
}
connect();
