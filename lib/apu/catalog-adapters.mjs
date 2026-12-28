// Source-specific fixture schemas. Retail prices are normalized to toman.
export function inventory(availability, units) {
  if (availability === 'out' && (units == null || units === 0))
    return {verifiedStock:true, stock:0, availability:'out'};
  if (availability === 'available' && Number.isSafeInteger(units) && units > 0)
    return {verifiedStock:true, stock:units, availability:'available'};
  return {verifiedStock:false, stock:null, availability:availability === 'available' && units == null ? 'published-available' : 'unknown'};
}

export function qoqnoos(row) {
  return {...row.book, source:'qoqnoos', sourceId:row.code, observedAt:row.observedAt,
    price:row.retailToman, verifiedPrice:row.retailConfirmed === true,
    ...inventory(row.availability,row.units)};
}

export function gostaresh(row) {
  const price = row.retailRial / 10;
  return {...row.book, source:'gostaresh', sourceId:row.sku, observedAt:row.observedAt,
    price, verifiedPrice:row.published === true && Number.isSafeInteger(row.retailRial) && Number.isSafeInteger(price),
    ...inventory(row.status,row.count)};
}
