import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePublicBook,readPublicBook} from '../lib/apu/public-catalog.mjs';
import {previewBook} from '../lib/apu/bookstore-preview.mjs';

const time=1700000000000;
const url='https://qoqnoosp.com/product/detail/12/sample';
function q(price,stock='موجودی دارد',qty='') {
  const fields={'عنوان':'نمونه','شابک':'9780306406157','ناشر':'ناشر','مولف':'نویسنده','نوبت چاپ':'۲',
    'قیمت':price,'تیراژ':'900','تعداد موجودی':qty};
  const rows=Object.entries(fields).map(([key,value])=>
    '<li><div class="first">'+key+' :</div><div class="last">'+value+'</div></li>').join('');
  return parsePublicBook('<div class="product-detail"><div class="description">'+rows+
    '<select id="SimilarGoods"><option>ناموجود</option><option value="/product/detail/12/sample" selected>- '+stock+
    '</option></select></div></div>',url,time);
}
function g(offer) {
  const data={'@type':'Book',name:'نمونه',isbn:'9780306406157',bookEdition:'2',offers:offer};
  return parsePublicBook('<script type="application/ld+json">'+JSON.stringify(data)+'</script>','https://gbook.ir/example',time);
}
test('selected Qoqnoos edition only, no quantity inferred from print run',()=>{
  const row=q('۱۲٬۰۰۰ تومان');
  assert.equal(row.url,url);
  assert.equal(row.observedAt,time);
  assert.equal(row.price,12000);
  assert.equal(row.stock,null);
  assert.equal(row.publishedAvailability,'available');
  assert.equal(q('12000').price,null);
  assert.equal(q('12000 ریال','موجود نیست').stock,0);
  assert.equal(q('12000 ریال','موجودی دارد','۴').stock,4);
  assert.equal(q('12000 ریال','موجود نیست','۴').stock,null);
});
test('Gostaresh synthetic structured offer requires explicit currency and availability',()=>{
  assert.equal(g({price:25000}).price,null);
  assert.equal(g({price:25000,priceCurrency:'IRR'}).price,2500);
  assert.equal(g({price:25001,priceCurrency:'IRR'}).price,null);
  assert.equal(g({availability:'https://schema.org/InStock'}).stock,null);
  assert.equal(g({availability:'https://schema.org/OutOfStock'}).stock,0);
  assert.equal(g({availability:'https://schema.org/InStock',inventoryLevel:{value:3}}).stock,3);
  assert.equal(g([{price:2},{price:4}]).price,null);
});
test('missing data and foreign URLs fail closed',async()=>{
  for(const page of [url,'https://gbook.ir/']){
    assert.equal(parsePublicBook('<p>Waiting</p>',page,time).status,'unverified');
  }
  await assert.rejects(readPublicBook('https://gbook.ir.example.invalid/'),/public catalog/);
});
test('edition fallback through existing preview engine',()=>{
  const source={...q('500 تومان'),destinationCategoryId:'fiction'};
  const run=edition=>previewBook({source,allowedCategoryIds:['fiction'],protectedCategoryIds:[],
    products:[{...source,id:'one',isbn:null,edition,visibility:'visible',categoryIds:['fiction'],price:400}]});
  assert.equal(run('2').id,'one');
  assert.equal(run('3').action,'review');
});
