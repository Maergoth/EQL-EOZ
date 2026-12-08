// Owner-approved content cutover, independent of the user's browse filter.
export const CONTRIBUTION_ERA_CUTOVER_AT='2026-12-08T00:01:38Z';
const cutoff=Date.parse(CONTRIBUTION_ERA_CUTOVER_AT);
const stamp=value=>typeof value==='number'?new Date(value).getTime():value instanceof Date?value.getTime():typeof value==='string'&&value.trim()?Date.parse(value):NaN;
const eraAt=at=>at>=cutoff?'Kunark Era':'Classic Era';
const authored=value=>typeof value==='string'&&value.trim()?value.trim():null;

export function getCurrentContributionEra(now=Date.now()){
    const at=stamp(now);return eraAt(Number.isFinite(at)?at:Date.now());
}

// New wiki pages use the publication era even when their private evidence or
// saved draft was captured earlier. Existing article updates retain their text.
export function publicationEraAtTime(now=Date.now()){
    return getCurrentContributionEra(now);
}

export function contributionEraForCandidate(candidate={}, {createdAt,now=Date.now(),legacy=false}={}){
    const field=candidate.fields?.era;
    const explicit=authored(candidate.era)||authored(typeof field==='string'?field:field?.confirmed===true?field.value:null);
    if(explicit)return explicit;
    for(const value of [createdAt,candidate.createdAt,candidate.capturedAt]){
        const at=stamp(value);if(Number.isFinite(at))return eraAt(at);
    }
    // An undated saved draft predates this policy. Newly appended evidence must
    // not turn that earlier draft into a new expansion's contribution.
    if(legacy||candidate.id)return 'Classic Era';
    const evidence=(Array.isArray(candidate.evidence)?candidate.evidence:[]).flatMap(entry=>[entry?.capturedAt,entry?.at]).map(stamp).filter(Number.isFinite);
    if(evidence.length)return eraAt(Math.min(...evidence));
    return getCurrentContributionEra(now);
}

export function defaultBrowseEra(packCurrentEra,now=Date.now()){
    const value=typeof packCurrentEra==='string'?packCurrentEra.trim().replace(/ Era$/,''):'';
    const later=['Kunark','Velious','Luclin','Planes of Power','Legacy of Ykesha','Lost Dungeons of Norrath','Gates of Discord','Omens of War'];
    if(later.includes(value))return value;
    return getCurrentContributionEra(now).replace(/ Era$/,'');
}
