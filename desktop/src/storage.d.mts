type Row=Record<string,any>;
export function storageIndex(character:Row):{goods:Row[];bags:Map<string,Row>;parent:(item:Row)=>string|null;weight:(items:Row[],nested?:boolean)=>number|null;children:Map<string|null,Row[]>};
export function limitOf(row?:Row):number|null;
export function clearStorage(item:Row):Row;
