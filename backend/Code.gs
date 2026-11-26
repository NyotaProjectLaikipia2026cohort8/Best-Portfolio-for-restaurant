/**
 * Le Rustique ordering backend — Google Apps Script
 * Configure Script Properties: SPREADSHEET_ID. Daraja credentials stay server-side.
 */
const SHEETS={orders:'Orders',customers:'Customers',payments:'Payments',items:'OrderItems',audit:'AuditLog'};
const MENU={
'lr-burger-classic':{name:'Classic Rustique Burger',price:850},'lr-burger-bbq':{name:'Smoky BBQ Burger',price:980},'lr-burger-chicken':{name:'Crispy Chicken Burger',price:780},
'lr-pizza-margherita':{name:'Wood-Fired Margherita',price:1100},'lr-pizza-pepperoni':{name:'Pepperoni Fire Pizza',price:1450},'lr-pizza-chicken':{name:'Chicken & Pesto Pizza',price:1450},
'lr-pasta':{name:'Creamy Chicken Pasta',price:1250},'lr-wings':{name:'Rustique Chicken Wings',price:750},'lr-fries':{name:'Seasoned Fries',price:350},'lr-salad':{name:'Garden Fresh Salad',price:550},'lr-lemonade':{name:'Fresh Lemonade',price:300},'lr-juice':{name:'Fresh Seasonal Juice',price:350}};
function setupLeRustiqueSheets(){
 const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw new Error('Set SPREADSHEET_ID in Script Properties.');
 const ss=SpreadsheetApp.openById(id),h={Orders:['OrderID','CreatedAt','CustomerName','Phone','Email','OrderType','Table','PreferredTime','Address','Notes','Subtotal','DeliveryFee','Total','PaymentMethod','PaymentStatus','OrderStatus','Source'],Customers:['Phone','Name','Email','CreatedAt','LastOrderAt','OrderCount'],Payments:['PaymentID','OrderID','Phone','Amount','Provider','MerchantRequestID','CheckoutRequestID','Receipt','Status','CreatedAt','UpdatedAt','RawCallback'],OrderItems:['OrderID','ItemID','ItemName','Quantity','UnitPrice','LineTotal'],AuditLog:['Timestamp','Actor','Action','Reference','Details']};
 Object.keys(h).forEach(n=>{let s=ss.getSheetByName(n)||ss.insertSheet(n);if(!s.getLastRow())s.appendRow(h[n]);s.setFrozenRows(1)});return{ok:true,sheets:Object.keys(h)};
}
function doGet(e){const a=e?.parameter?.action||'health';if(a==='health')return out_({ok:true,service:'Le Rustique Orders API',version:'1.0'});if(a==='orderStatus')return out_(status_(String(e.parameter.orderId||''),String(e.parameter.phone||'')));return out_({ok:false,message:'Unknown action'});}
function doPost(e){try{const b=JSON.parse(e?.postData?.contents||'{}');if(b.action==='createOrder')return out_(createOrder_(b));if(b.action==='darajaCallback')return out_(darajaCallback_(b));return out_({ok:false,message:'Unsupported action'});}catch(err){audit_('system','request_error','',err.message);return out_({ok:false,message:err.message||'Request failed'});}}
function createOrder_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);try{
 const ss=db_(),c=b.customer||{},phone=phone_(c.phone);if(!c.name)throw Error('Customer name is required.');
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>30)throw Error('Your basket is empty or invalid.');
 const items=b.items.map(x=>{const p=MENU[String(x.id||'')],q=Math.floor(Number(x.quantity));if(!p||!Number.isInteger(q)||q<1||q>20)throw Error('Invalid menu item or quantity.');return{id:String(x.id),name:p.name,quantity:q,price:p.price,total:q*p.price};});
 const subtotal=items.reduce((s,x)=>s+x.total,0);if(subtotal<1||subtotal>100000)throw Error('Order total is outside the permitted range.');
 const id='LR-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyMMdd-HHmmss')+'-'+Math.floor(1000+Math.random()*9000),now=new Date();
 ss.getSheetByName('Orders').appendRow([id,now,String(c.name).slice(0,100),phone,String(c.email||'').slice(0,150),String(c.service||'dine-in'),String(c.table||'').slice(0,30),String(c.time||''),String(c.address||'').slice(0,300),String(c.notes||'').slice(0,500),subtotal,0,subtotal,String(c.payment||'mpesa'),'PENDING','RECEIVED',String(b.source||'web').slice(0,60)]);
 items.forEach(x=>ss.getSheetByName('OrderItems').appendRow([id,x.id,x.name,x.quantity,x.price,x.total]));customer_(ss,phone,String(c.name),String(c.email||''),now);audit_('customer','order_created',id,'KES '+subtotal);
 return{ok:true,orderId:id,total:subtotal,currency:'KES',paymentStatus:'PENDING',message:'Order received for restaurant confirmation.'};
 }finally{lock.releaseLock();}
}
function customer_(ss,p,n,e,now){const s=ss.getSheetByName('Customers'),v=s.getDataRange().getValues();for(let i=1;i<v.length;i++)if(String(v[i][0])===p){s.getRange(i+1,2,1,5).setValues([[n,e,v[i][3]||now,now,Number(v[i][5]||0)+1]]);return;}s.appendRow([p,n,e,now,now,1]);}
function status_(id,p){if(!/^LR-[0-9]{6}-[0-9]{6}-[0-9]{4}$/.test(id))return{ok:false,message:'Invalid order reference.'};const v=db_().getSheetByName('Orders').getDataRange().getValues();for(let i=1;i<v.length;i++)if(String(v[i][0])===id&&String(v[i][3])===phone_(p))return{ok:true,orderId:id,status:v[i][15],paymentStatus:v[i][14],total:v[i][12]};return{ok:false,message:'Order not found.'};}
function darajaCallback_(b){const cb=b.Body?.stkCallback;if(!cb)return{ok:false,message:'Invalid callback'};const ss=db_(),s=ss.getSheetByName('Payments'),v=s.getDataRange().getValues(),checkout=String(cb.CheckoutRequestID||'');for(let i=1;i<v.length;i++)if(String(v[i][6])===checkout){const ok=Number(cb.ResultCode)===0,meta=cb.CallbackMetadata?.Item||[],receipt=meta.find(x=>x.Name==='MpesaReceiptNumber')?.Value||'',state=ok?'PAID':'FAILED';s.getRange(i+1,8,1,5).setValues([[receipt,state,new Date(),new Date(),JSON.stringify(b).slice(0,45000)]]);updatePayment_(ss,String(v[i][1]),state);audit_('daraja','payment_'+state,String(v[i][1]),receipt);return{ok:true};}audit_('daraja','unmatched_callback',checkout,'No matching checkout ID');return{ok:true};}
function updatePayment_(ss,id,state){const s=ss.getSheetByName('Orders'),v=s.getDataRange().getValues();for(let i=1;i<v.length;i++)if(String(v[i][0])===id){s.getRange(i+1,15).setValue(state);return;}}
function phone_(v){let p=String(v||'').replace(/[\\s-]/g,'');if(/^0[17][0-9]{8}$/.test(p))p='254'+p.slice(1);if(/^\\+254[17][0-9]{8}$/.test(p))p=p.slice(1);if(!/^254[17][0-9]{8}$/.test(p))throw Error('Enter a valid Kenyan mobile number.');return p;}
function db_(){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw Error('Backend is not configured.');return SpreadsheetApp.openById(id);}
function audit_(a,x,r,d){try{db_().getSheetByName('AuditLog').appendRow([new Date(),a,x,r,String(d||'').slice(0,1000)]);}catch(e){}}
function out_(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);}
