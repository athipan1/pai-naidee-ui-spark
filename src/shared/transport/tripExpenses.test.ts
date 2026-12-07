import { describe,expect,it } from 'vitest';
import { cheaperRoute,readAdmissionLines,tripExpenseLedger } from './tripExpenses';

describe('itemized trip expenses',()=>{
 it('subtracts each known cost once and does not classify an unknown trip total as affordable',()=>{
  const paid={id:'a',name:'Park',amount:250,sourceUrl:'https://example.test/'};
  const x=tripExpenseLedger(5000,1250,{returnTransport:'900',accommodation:'850.50',meals:'500'},[paid,paid,{id:'b',name:'Unknown',amount:null}],true);
  expect(x).toMatchObject({known:3750.5,balance:1249.5,missing:['localTransport','admissions'],overBudget:false});
 });
 it('honors explicit zeros and a manual admission override without double counting',()=>{
  const x=tripExpenseLedger(1000,300,{outbound:'900',returnTransport:'0',localTransport:'0',accommodation:'0',meals:'400',admissions:'100'},
   [{id:'known',name:'Known',amount:800}],true);
  expect(x).toMatchObject({known:800,balance:200,missing:[],hasManualAdmission:true});
 });
 it('detects shortfall even if other costs are unknown and separates fixed overage',()=>{
  const x=tripExpenseLedger(1500,null,{outbound:'800',meals:'200',accommodation:'600'},[],false);
  expect(x).toMatchObject({known:1600,balance:-100,overBudget:true,fixedOver:true,outboundCost:800});
 });
 it('never promotes a partial cheap-looking fare into a cheaper recommendation',()=>{
  const current={id:'current',title:'Current',destinationId:'d',estimatePerPerson:450};
  expect(cheaperRoute(current,[{...current,id:'unknown',knownPerPerson:10,estimatePerPerson:null},
    {...current,id:'complete',estimatePerPerson:300}],2,900)).toMatchObject({choice:{id:'complete'},total:600,saving:300});
 });
 it('reads only evidenced itinerary items from the returned quote',()=>{
  const days=[{stops:[{id:'1',name:'A'},{id:'2',name:'B'}]}];
  expect(readAdmissionLines(days,{method:'itemized',admissions:[{id:'1',name:'A',amount:0,sourceUrl:'https://example.test/'},{id:'2',name:'B',amount:20}]}))
   .toEqual([{id:'1',name:'A',amount:0,sourceUrl:'https://example.test/',checkedAt:undefined},{id:'2',name:'B',amount:null}]);
 });
});
