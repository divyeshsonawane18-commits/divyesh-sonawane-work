// Classify provider train categories, with names as a fallback for generic MAIL_EXPRESS.
const TRAIN_TYPES = Object.freeze({
 rajdhani:{label:"Rajdhani",color:"#d52f38"},
 garib:{label:"Garib Rath",color:"#145937"},
 express:{label:"Mail / SF / Express",color:"#2675d5"},
 duronto:{label:"Duronto",color:"#a8c72d"},
 passenger:{label:"MEMU / DEMU / Passenger",color:"#93552f"},
 vande:{label:"Vande Bharat / Amrit Bharat",color:"#ed841c"},
 special:{label:"Special",color:"#854bbd"},
 other:{label:"Other / Unknown",color:"#657580"}
});
function trainType(train){
 const category=String(train.category||"").toUpperCase().replace(/[^A-Z0-9]/g," ");
 const name=String(train.name||"").toUpperCase().replace(/[^A-Z0-9]/g," ");
 const raw=category+" "+name,compact=raw.replace(/\s+/g,"");
 if(/\bSPECIAL\b|\bSPL\b/.test(raw)||/^0\d{4}$/.test(String(train.id||"")))return "special";
 if(compact.includes("RAJDHANI")||/\bRAJDHANI\b/.test(raw))return "rajdhani";
 if(/G[AE]R[EI][EI]?B(RATH|RAT H)/.test(compact)||compact.includes("GARIBRATH")||compact.includes("GAREEBRATH")||compact.includes("GARIBRAT")||compact.includes("GAREEBRAT"))return "garib";
 if(compact.includes("DURONTO"))return "duronto";
 if(compact.includes("VANDEBHARAT")||compact.includes("AMRITBHARAT")||/\bVB\b/.test(category))return "vande";
 if(/\b(MEMU|DEMU|PASSENGER|PASS|EMU)\b/.test(raw))return "passenger";
 if(/\b(MAIL|SUPERFAST|EXPRESS|EXP|SF|SFAST|INTERCITY|SHATABDI|TEJAS|HUMSAFAR|ANTYODAYA|SAMPARK|GARIBRATH|DOUBLEDECKER)\b/.test(raw)||compact.includes("SUPERFAST")||compact.includes("MAILSP"))return "express";
 return "other";
}
