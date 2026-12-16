type Start = Record<string,any>;
export type Answers = {home?:string,motive?:string};
export const motives: {id:string,label:string,region:string,reason:string}[];
export function suggestStart(starts:Start[],answers?:Answers,backgroundId?:string):{id:string,reason:string,matched:boolean};
export function openingScene(start:Start,motive?:string):string;
