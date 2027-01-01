"use strict";
const assert=require("assert");
const G=require("../game.js");
let n=0;const t=(name,fn)=>{fn();n++;console.log("ok -",name);};
t("słownik: same 5-literowe, bez duplikatów",()=>{
  assert.ok(G.SLOWA.length>=20);
  assert.ok(G.SLOWA.every(w=>/^[A-Z]{5}$/.test(w)));
  assert.strictEqual(new Set(G.SLOWA).size,G.SLOWA.length);
});
t("słowo dnia deterministyczne i ze słownika",()=>{
  assert.strictEqual(G.slowoDnia("2026-12-27"),G.slowoDnia("2026-12-27"));
  assert.ok(G.SLOWA.includes(G.slowoDnia("2026-12-27")));
  assert.ok(G.SLOWA.includes(G.slowoDnia("2027-01-01")));
});
t("normalizacja polskich znaków",()=>assert.strictEqual(G.normalizuj("łąpka!"),"LAPKA"));
t("walidacja próby akceptuje tylko słowa słownika po normalizacji",()=>{
  assert.strictEqual(G.poprawnaProba("łąpka"),true);
  assert.strictEqual(G.poprawnaProba("ABCDE"),false);
  assert.strictEqual(G.poprawnaProba("LAP"),false);
});
t("odtwarzanie partii przelicza oceny i zachowuje niedokończone próby",()=>{
  const s=G.odtworzPartie({data:"2027-01-01",proby:["PAZUR"],koniec:false,wygrana:false},"2027-01-01","LAPKA");
  assert.deepStrictEqual(s,{proby:["PAZUR"],oceny:[G.ocen("PAZUR","LAPKA")],koniec:false,wygrana:false});
});
t("odtwarzanie partii przywraca stan końcowy i odrzuca błędne lub obce zapisy",()=>{
  const wygrana=G.odtworzPartie({data:"2027-01-01",proby:["LAPKA"],koniec:true,wygrana:true},"2027-01-01","LAPKA");
  assert.strictEqual(wygrana.koniec,true);assert.strictEqual(wygrana.wygrana,true);
  assert.strictEqual(G.odtworzPartie({data:"2026-12-31",proby:[]},"2027-01-01","LAPKA"),null);
  assert.strictEqual(G.odtworzPartie({data:"2027-01-01",proby:["XXXXX"]},"2027-01-01","LAPKA"),null);
  assert.strictEqual(G.odtworzPartie({data:"2027-01-01",proby:["LAPKA","PAZUR"],koniec:true,wygrana:true},"2027-01-01","LAPKA"),null);
  assert.strictEqual(G.odtworzPartie({data:"2027-01-01",proby:["PAZUR"],koniec:true,wygrana:false},"2027-01-01","LAPKA"),null);
  assert.strictEqual(G.odtworzPartie({data:"2027-01-01",proby:Array(7).fill("PAZUR")},"2027-01-01","LAPKA"),null);
});
t("ocena: trafienie w punkt",()=>assert.deepStrictEqual(G.ocen("LAPKA","LAPKA"),[2,2,2,2,2]));
t("ocena: duplikaty uczciwie",()=>{
  /* cel LAPKA ma jedno P; próba PPXYZ: tylko jedno P żółte */
  assert.deepStrictEqual(G.ocen("PPXYZ","LAPKA"),[1,0,0,0,0]);
  assert.deepStrictEqual(G.ocen("AKPAL","LAPKA"),[1,1,2,1,1]);
});
t("streak: wygrana po wygranej rośnie, przerwa resetuje do 1",()=>{
  let s=G.nowyStreak(null,"2026-12-26",true);assert.strictEqual(s.streak,1);
  s=G.nowyStreak(s,"2026-12-27",true);assert.strictEqual(s.streak,2);assert.strictEqual(s.best,2);
  s=G.nowyStreak(s,"2026-12-30",true);assert.strictEqual(s.streak,1);assert.strictEqual(s.best,2);
});
t("streak: porażka zeruje, ten sam dzień nie liczy dwa razy",()=>{
  let s=G.nowyStreak(null,"2026-12-27",true);
  const s2=G.nowyStreak(s,"2026-12-27",false);assert.strictEqual(s2.streak,1);assert.strictEqual(s2.played,1);
  s=G.nowyStreak(s,"2026-12-28",false);assert.strictEqual(s.streak,0);
});
t("linia lansu: wynik, siatka, pex i senis",()=>{
  const l=G.liniaLansu("2026-12-27",["LAPKA"],[[2,2,2,2,2]],3);
  assert.ok(l.includes("PAWLANS 2026-12-27 1/6"));assert.ok(l.includes("🟩🟩🟩🟩🟩"));assert.ok(l.includes("pex i senis"));
});
console.log(n+"/"+n+" testów PAWLANS zielonych");
