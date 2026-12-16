import {storeId} from '../../lib/apu/datoverse-plan.mjs';

export function sample(now) {
  const book={title:'کتاب نمونه',author:'نویسنده نمونه',publisher:'ناشر نمونه',edition:'1',
    description:'شرح جدید',image:'cover-a',isbn:'9780306406157',destinationFieldsVerified:true,
    categories:[{id:'fiction',name:'داستان'}]};
  const product={...book,storeId,id:'existing',categoryIds:['books'],visibility:'visible',
    image:'cover-old',description:'شرح قبلی',price:350,stock:5};
  const sources=['qoqnoos','gostaresh'];
  return {
    expiresAt:now+600000,setup:{industry:'bookstore',platform:'digify',storeId,sources}, complete:true,
    categories:[{storeId,id:'books',name:'داستان'}],
    mappings:sources.map(source=>({storeId,source,sourceCategoryId:'fiction',state:'allow',destinationCategoryId:'books'})),
    feeds:{
      qoqnoos:{storeId,host:'qoqnoosp.com',rows:[{storeId,code:'q1',book,observedAt:now,retailToman:500,retailConfirmed:true,availability:'available',units:3}]},
      gostaresh:{storeId,host:'gbook.ir',rows:[{storeId,sku:'g1',book:{...book,title:'داستان دیگر',isbn:'9789643113445',image:'cover-b'},
        observedAt:now,retailRial:6000,published:true,status:'available',count:2}]}
    },
    products:[product]
  };
}
