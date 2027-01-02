"use strict";
/* PAWLANS — codzienne wyzwanie słowne PawLang. Pex i senis pilnują słownika.
   Grafika ręczna (SVG w index.html), zero generacji AI. */
const SLOWA = [
  "LAPKA","PAZUR","KOCUR","LESNY","SARNA","WYDRA","KOTEK","SZOPA","NORKA","BOBRY",
  "WILKI","LISEK","ZAJAC","ZURAW","ORZEL","SROKA","WRONA","GESEK","KURKA","BARAN",
  "KONIK","JEZYK","USZKO","WASIK","FUTRO","ROZKI","SOKOL"
];
function normalizuj(s){
  const mapa={Ą:"A",Ć:"C",Ę:"E",Ł:"L",Ń:"N",Ó:"O",Ś:"S",Ź:"Z",Ż:"Z"};
  return String(s||"").toUpperCase().replace(/[ĄĆĘŁŃÓŚŹŻ]/g,c=>mapa[c]).replace(/[^A-Z]/g,"");
}
function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h;}
function slowoDnia(dataISO){return SLOWA[hash("pawlans:"+dataISO)%SLOWA.length];}
function poprawnaProba(proba){return SLOWA.includes(normalizuj(proba));}
function odtworzPartie(zapis,dataISO,cel){
  if(!zapis||typeof zapis!=="object"||zapis.data!==dataISO||!Array.isArray(zapis.proby)||zapis.proby.length>6)return null;
  const proby=[];const oceny=[];let koniec=false,wygrana=false;
  for(const surowa of zapis.proby){
    const p=normalizuj(surowa);
    if(p.length!==5||!poprawnaProba(p)||koniec)return null;
    const o=ocen(p,cel);proby.push(p);oceny.push(o);
    if(p===cel){koniec=true;wygrana=true;}
    else if(proby.length===6)koniec=true;
  }
  if(zapis.koniec!==koniec||koniec&&zapis.wygrana!==wygrana)return null;
  return {proby,oceny,koniec,wygrana};
}
/* ocena: 2 = na miejscu, 1 = jest gdzie indziej, 0 = brak; duplikaty uczciwie */
function ocen(proba,cel){
  proba=normalizuj(proba);cel=normalizuj(cel);
  const wynik=[0,0,0,0,0],zostale={};
  for(let i=0;i<5;i++){if(proba[i]===cel[i])wynik[i]=2;else zostale[cel[i]]=(zostale[cel[i]]||0)+1;}
  for(let i=0;i<5;i++){if(wynik[i]!==2&&zostale[proba[i]]>0){wynik[i]=1;zostale[proba[i]]--;}}
  return wynik;
}
/* Najlepsza znana ocena litery pozostaje widoczna po kolejnych próbach. */
function stanLiter(proby,oceny){
  const wynik={};
  proby.forEach((proba,r)=>{
    for(let i=0;i<proba.length;i++){
      const litera=proba[i],ocena=oceny[r][i];
      wynik[litera]=Math.max(wynik[litera]??-1,ocena);
    }
  });
  return wynik;
}
function wczoraj(dataISO){const d=new Date(dataISO+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
function nowyStreak(stan,dataISO,wygrana){
  stan=stan||{streak:0,best:0,lastWin:null,lastDay:null,played:0,wins:0};
  if(stan.lastDay===dataISO)return stan;
  const s={...stan,lastDay:dataISO,played:(stan.played||0)+1};
  if(wygrana){s.streak=(stan.lastWin===wczoraj(dataISO))?(stan.streak||0)+1:1;s.lastWin=dataISO;s.wins=(stan.wins||0)+1;}
  else s.streak=0;
  s.best=Math.max(s.best||0,s.streak);
  return s;
}
function liniaLansu(dataISO,proby,oceny,streak){
  const siatka=oceny.map(o=>o.map(v=>v===2?"🟩":v===1?"🟨":"⬛").join("")).join("\n");
  const wynik=oceny.length&&oceny[oceny.length-1].every(v=>v===2)?proby.length+"/6":"X/6";
  return "PAWLANS "+dataISO+" "+wynik+" 🔥"+streak+"\n"+siatka+"\npex i senis lansują się ze mną 🐾";
}
const api={SLOWA,normalizuj,hash,slowoDnia,poprawnaProba,odtworzPartie,ocen,stanLiter,wczoraj,nowyStreak,liniaLansu};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(typeof window!=="undefined")window.Pawlans=api;
