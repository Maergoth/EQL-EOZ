// Check the whole payout before stripping the leading stack count. A metal
// name alone, or a stack of Silver Rings, is still an item.
const amount=String.raw`(?:\d{1,3}(?:,\d{3})+|\d+) (?:platinum|gold|silver|copper)(?: pieces?)?`;
const payout=new RegExp(`^${amount}(?:(?:, ?| )(?:and )?${amount})*$`,'i');
const normalize=value=>String(value??'').trim().replace(/\s+/g,' ').replace(/ ,/g,',');

// Older log records moved the first amount into the quantity field. Only
// reconstruct it when another quantified denomination proves a mixed payout.
export function isCoinLootName(value){
    const text=normalize(value);
    if(/^(?:a )?coin$/i.test(text)||/^(?:a|an) (?:platinum|gold|silver|copper) piece$/i.test(text))return true;
    return payout.test(text)||(/^[a-z]+[ ,].*\d/i.test(text)&&payout.test('1 '+text));
}
