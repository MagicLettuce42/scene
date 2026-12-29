import {cleanManga,mangaGenres,type Manga} from './manga-state';

const labels = new Map(mangaGenres.map(label => [label.toLowerCase().replaceAll(" ", "-"), label]));
type Category = { id?: string; type?: string; attributes?: { slug?: string } };
function categoryIndex(included: unknown) {
  const genres = new Map<string, string>();
  if (Array.isArray(included)) for (const category of included as Category[]) {
    if (category?.type !== "categories" || typeof category.id !== "string") continue;
    const label = labels.get(category.attributes?.slug || "");
    if (label) genres.set(category.id, label);
  }
  return (refs: unknown) => Array.isArray(refs) ? refs.flatMap(ref =>
    ref?.type === "categories" && genres.has(ref.id) ? [genres.get(ref.id)] : []) : [];
}
const cache=new Map<string,{at:number;data:{manga:Manga[];hasMore:boolean;page:number}}>(),pending=new Map<string,Promise<any>>();
let nextRequest=0;
export async function searchManga(query:string,page=1){
 const key=JSON.stringify([query,page]),hit=cache.get(key);if(hit&&Date.now()-hit.at<3600000)return hit.data;
 if(pending.has(key))return pending.get(key);
 const task=(async()=>{if(nextRequest-Date.now()>3000)throw Error("Manga catalogue is busy.");const start=Math.max(Date.now(),nextRequest);nextRequest=start+1100;if(start>Date.now())await new Promise(r=>setTimeout(r,start-Date.now()));
 const params=new URLSearchParams({'page[limit]':'12','page[offset]':String((page-1)*12)});if(query)params.set('filter[text]',query);else params.set('sort','-userCount');
 const request=(query:URLSearchParams)=>fetch("https://kitsu.app/api/edge/manga?"+query,{
   headers:{Accept:"application/vnd.api+json"},signal:AbortSignal.timeout(12000)
 });
 const enriched = new URLSearchParams(params);
 enriched.set("include","categories");
 enriched.set("fields[categories]","title,slug");
 let response=await request(enriched);
 // Keep ordinary search available if this endpoint stops supporting category inclusion.
 if (response.status === 400 || response.status === 422) response=await request(params);
 if(!response.ok)throw Error('Manga catalogue could not connect. Try again shortly.');const body:any=await response.json();if(!Array.isArray(body.data))throw Error('Manga catalogue response was incomplete.');
 const genresFor=categoryIndex(body.included);
 const manga:Manga[]=body.data.filter((r:any)=>r.type==='manga'&&r.attributes?.ageRating!=='R18'&&r.attributes?.nsfw!==true).map((r:any)=>{const a=r.attributes;return cleanManga({id:'kitsu-'+r.id,genres:genresFor(r.relationships?.categories?.data),name:a.canonicalTitle||a.titles?.en||a.titles?.en_jp,slug:a.slug,summary:a.synopsis,poster:a.posterImage?.medium||a.posterImage?.original||null,chapters:a.chapterCount,volumes:a.volumeCount,publication:a.status,startDate:a.startDate});}).filter((m:Manga|null):m is Manga=>!!m);
 const data={manga,page,hasMore:page<50&&!!body.links?.next};if(cache.size>=100)cache.delete(cache.keys().next().value!);cache.set(key,{at:Date.now(),data});return data;})();pending.set(key,task);try{return await task;}finally{pending.delete(key);}
}

const chaptersByManga=new Map<string,{at:number;chapters:{number:number;date:string}[]}>();
export async function chapterDates(id:string){
 const previous=chaptersByManga.get(id);
 if(previous&&Date.now()-previous.at<3600000)return previous.chapters;
 if(!/^[1-9]\d{0,9}$/.test(id))throw Error("Invalid manga.");
 const params=new URLSearchParams({"filter[mangaId]":id,"page[limit]":"20",sort:"-number"});
 const response=await fetch("https://kitsu.app/api/edge/chapters?"+params,{headers:{Accept:"application/vnd.api+json"},signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error("Chapter dates unavailable.");
 const data=await response.json() as {data:{type:string;attributes:{published?:string;number:number}}[]};
 const chapters=data.data.flatMap(({type,attributes:a})=>type==="chapters"&&typeof a.published==="string"&&Number.isFinite(a.number)?[{number:a.number,date:a.published.slice(0,10)}]:[]);
 if(chaptersByManga.size>=100)chaptersByManga.delete(chaptersByManga.keys().next().value!);
 chaptersByManga.set(id,{at:Date.now(),chapters});
 return chapters;
}
