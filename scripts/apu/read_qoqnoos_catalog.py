#!/usr/bin/env python3
"""Convert the distributor's public available-products ZIP to safe catalog JSONL.

This is ingestion only: cover filenames are not URLs, cover prices are not
merchant prices, and list membership is not a verified sellable stock count.
Requires openpyxl. The reader does not make network requests.
"""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import unicodedata
from zipfile import ZipFile
from openpyxl import load_workbook

MAX_ARCHIVE = 32 * 1024 * 1024
MAX_XML = 90 * 1024 * 1024
COLUMNS = ('شابک','نام کتاب','کدکالا سیستم','ناشر','مولف','مترجم','نوع جلد','قطع',
           'تعداد صفحات','نوبت چاپ','پشت جلد','مشخصه 6','گروه','GroupFamily','GoodLinearGroups','فعال')
NORMAL = str.maketrans('كي۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','کی01234567890123456789')

def clean(value):
    return ' '.join(unicodedata.normalize('NFKC',str(value if value is not None else '')).translate(NORMAL).replace('\u200c',' ').split())

def number(value):
    s=clean(value).replace(',','').replace('٬','')
    return int(s) if re.fullmatch(r'[0-9]{1,12}',s) else None

def categories(value):
    return [{'name':name.strip(' ,،'), 'id':key} for name,key in re.findall(r'([^,،]+?)\s*\(\s*([0-9]+)\s*\)',clean(value))]

def load(path):
    if path.stat().st_size>MAX_ARCHIVE: raise ValueError('Archive is too large')
    payload=path.read_bytes()
    with ZipFile(io.BytesIO(payload)) as z:
        tabs=[entry for entry in z.infolist() if PurePosixPath(entry.filename).name=='کتب موجود.xlsx']
        if len(tabs)!=1 or tabs[0].file_size>MAX_ARCHIVE: raise ValueError('Expected exactly one catalog workbook')
        excel=z.read(tabs[0])
    with ZipFile(io.BytesIO(excel)) as z:
        if sum(e.file_size for e in z.infolist())>MAX_XML: raise ValueError('Expanded catalog exceeds size limit')
    return excel,sha256(payload).hexdigest()

def rows(excel):
    wb=load_workbook(io.BytesIO(excel),read_only=True,data_only=True,keep_links=False)
    try:
        if len(wb.worksheets)!=1:raise ValueError('Expected exactly one catalog sheet')
        it=wb.active.values
        header=[clean(v) for v in next(it)]
        if len(header)!=len(set(header)) or any(c not in header for c in COLUMNS):raise ValueError('Catalog layout changed')
        ix={k:header.index(k) for k in COLUMNS}
        for r in it:
            get=lambda k:r[ix[k]]
            id=clean(get('کدکالا سیستم'))
            title=clean(get('نام کتاب'))
            if not id or not title:continue
            active=clean(get('فعال'))
            if active!='فعال':continue
            yield {'source':'qoqnoos','sourceId':id,'title':title,'isbn':clean(get('شابک')),
                   'publisher':clean(get('ناشر')),'author':clean(get('مولف')),'translator':clean(get('مترجم')),
                   'binding':clean(get('نوع جلد')),'format':clean(get('قطع')),'pages':number(get('تعداد صفحات')),
                   'edition':number(get('نوبت چاپ')),'coverPricePublished':number(get('پشت جلد')),
                   'coverFileName':clean(get('مشخصه 6')),'sourceCategoryName':clean(get('گروه')),
                   'sourceCategories':categories(get('GoodLinearGroups')),'ancestorCategories':categories(get('GroupFamily')),
                   'availabilityHint':'listed','verifiedStock':False,'verifiedPrice':False}
    finally:
        wb.close()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path);p.add_argument('--summary',action='store_true')
    args=p.parse_args();excel,digest=load(args.archive)
    ids=set(); duplicates=0; count=0; priced=0; coded=0
    for row in rows(excel):
        count+=1
        priced+=row['coverPricePublished'] is not None
        coded+=bool(row['sourceCategories'])
        duplicates+=row['sourceId'] in ids
        ids.add(row['sourceId'])
        if not args.summary:print(json.dumps(row,ensure_ascii=False,allow_nan=False))
    print(json.dumps({'rows':count,'uniqueSourceIds':len(ids),'duplicateIds':duplicates,'coverPriceRows':priced,
                      'codedCategoryRows':coded,'verifiedStockRows':0,'archiveSha256':digest},ensure_ascii=False),file=sys.stdout if args.summary else sys.stderr)

if __name__=='__main__':main()
