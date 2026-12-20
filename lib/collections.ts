import { validRules, type SmartRules } from "./smart-collections";
export type PersonalCollection = {id:string;name:string;members:Record<string,boolean>;rules?:SmartRules};
export const collectionId = (v:unknown):v is string => typeof v==='string'&&/^[a-f\d-]{36}$/i.test(v);
export const collectionName = (v:unknown):v is string => typeof v==='string'&&v.trim().length>0&&v.length<=50;
export function readCollections(value: Record<string, PersonalCollection | null> = {}): PersonalCollection[] {
  const result: PersonalCollection[] = [];
  for (const [id, c] of Object.entries(value)) {
    if (!collectionId(id) || !c || !collectionName(c.name)) continue;
    if (c.rules === undefined) result.push({ id, name: c.name, members: c.members || {} });
    else if (validRules(c.rules)) result.push({ id, name: c.name, members: {}, rules: c.rules });
    if (result.length >= 20) break;
  }
  return result;
}
export function newCollectionId(){const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;}
