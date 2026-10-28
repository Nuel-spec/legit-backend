// Ratios use exact integer arithmetic; cumulative differences ensure full reversal equals the snapshot.
export function proportional(total:number,part:number,whole:number){
  if(![total,part,whole].every(Number.isSafeInteger)||total<0||part<0||whole<=0||part>whole)throw new Error('Invalid allocation');
  return Number(BigInt(total)*BigInt(part)/BigInt(whole));
}
export const faultReasons=new Set(['wrong_item','damaged','defective','misdescribed','failed_delivery']);
export const returnPolicy={version:'2026-10-28-approved',windowDays:7,codEnabled:false,inspectionRequired:true};
