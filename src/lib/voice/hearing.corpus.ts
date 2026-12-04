import type { ServiceKey } from "@/config/requestQuestions";
import type { VehicleFamily } from "@/lib/vehicleClasses";

/**
 * How customers really say it, as the phone's recogniser writes it down: Tanglish spelt every which way,
 * English words the recogniser guessed for Tamil sounds ("patrol" for petrol, "punch her" for puncture),
 * Tamil script, and the "hello hello anna" of someone standing by a busy road.
 *
 * Each line: what was heard, the service it is about, and the vehicle family (undefined: the sentence
 * doesn't say, so Thozhan should ask). `null` means nothing should be read, because the words don't say it.
 */
export type Utterance = [text: string, service: ServiceKey | null, family?: VehicleFamily | null];

export const PUNCTURE: Utterance[] = [
  ["en bike puncture aayiduchu", "flat-tire", "bike"],
  ["en bike punchar aayiduchu", "flat-tire", "bike"],
  ["en bike pancher aagiduchu", "flat-tire", "bike"],
  ["bike panchar aayiruchu", "flat-tire", "bike"],
  ["bike puncher aayiduchu anna", "flat-tire", "bike"],
  ["bike punjar aayiduchu", "flat-tire", "bike"],
  ["en vandi panjar", "flat-tire", undefined],
  ["vandi punctur aayiduchu", "flat-tire", undefined],
  ["my car has a punture", "flat-tire", "car"],
  ["my car got a pancture", "flat-tire", "car"],
  ["car puncture", "flat-tire", "car"],
  ["the car tire is punch her", "flat-tire", "car"],
  ["my bike got punch are", "flat-tire", "bike"],
  ["scooty puncture aayiduchu", "flat-tire", "bike"],
  ["scooter puncherr", "flat-tire", "bike"],
  ["en scooty la kaathu illa", "flat-tire", "bike"],
  ["bike tyre la air illa", "flat-tire", "bike"],
  ["car tyre la kaathu irangiduchu", "flat-tire", "car"],
  ["car tayar flat aayiduchu", "flat-tire", "car"],
  ["car tyer flat", "flat-tire", "car"],
  ["my car tire burst", "flat-tire", "car"],
  ["car tyre vedichiduchu", "flat-tire", "car"],
  ["bike tyre kizhinjiduchu", "flat-tire", "bike"],
  ["front tyre air poyiduchu bike", "flat-tire", "bike"],
  ["my tyre is flat", "flat-tire", undefined],
  ["flat tyre", "flat-tire", undefined],
  ["i have a flat", "flat-tire", undefined],
  ["en baik pancher", "flat-tire", "bike"],
  ["en byke puncture", "flat-tire", "bike"],
  ["two wheeler puncture", "flat-tire", "bike"],
  ["two-wheeler tyre puncture aayiduchu", "flat-tire", "bike"],
  ["2 wheeler puncture", "flat-tire", "bike"],
  ["four wheeler puncture", "flat-tire", "car"],
  ["en kaar puncture", "flat-tire", "car"],
  ["lorry tyre puncture", "flat-tire", "commercial"],
  ["laari puncture aayiduchu", "flat-tire", "commercial"],
  ["en activa puncture", "flat-tire", "bike"],
  ["splendor puncture aayiduchu", "flat-tire", "bike"],
  ["pulsar ku puncture", "flat-tire", "bike"],
  ["swift car puncture", "flat-tire", "car"],
  ["என் பைக் பஞ்சர் ஆயிடுச்சு", "flat-tire", "bike"],
  ["காருக்கு டயர் பஞ்சர்", "flat-tire", "car"],
  ["ஸ்கூட்டி பஞ்சர்", "flat-tire", "bike"],
  ["பைக் பஞ்ச்சர்", "flat-tire", "bike"],
  ["டயர்ல காத்து இல்ல", "flat-tire", undefined],
];

export const BATTERY: Utterance[] = [
  ["car battery down aayiduchu", "battery", "car"],
  ["car battery dead", "battery", "car"],
  ["my car battery is dead", "battery", "car"],
  ["car battary down", "battery", "car"],
  ["car bettery problem", "battery", "car"],
  ["car batri down", "battery", "car"],
  ["car battry poyiduchu", "battery", "car"],
  ["car start aagala", "battery", "car"],
  ["car start aaga maatengudhu", "battery", "car"],
  ["vandi start aagala", "battery", undefined],
  ["my car won't start", "battery", "car"],
  ["my car is not starting", "battery", "car"],
  ["car self start aagala", "battery", "car"],
  ["self edukala car", "battery", "car"],
  ["bike self varala", "battery", "bike"],
  ["car jump start venum", "battery", "car"],
  ["கார் பேட்டரி டவுன்", "battery", "car"],
  ["கார் ஸ்டார்ட் ஆகல", "battery", "car"],
  ["பேட்டரி போயிடுச்சு", "battery", undefined],
];

export const FUEL: Utterance[] = [
  ["bike la petrol theernduchu", "fuel", "bike"],
  ["bike la patrol theernduchu", "fuel", "bike"],
  ["bike patrol illa", "fuel", "bike"],
  ["petrol theerndhuduchu bike", "fuel", "bike"],
  ["pettrol illa en scooty la", "fuel", "bike"],
  ["petrole finished bike", "fuel", "bike"],
  ["my car ran out of petrol", "fuel", "car"],
  ["my car ran out of fuel", "fuel", "car"],
  ["car diesel theernduchu", "fuel", "car"],
  ["lorry deasel illa", "fuel", "commercial"],
  ["tempo diesal theernduchu", "fuel", "commercial"],
  ["bike tank kaali", "fuel", "bike"],
  ["bike la petrol mudinjiduchu", "fuel", "bike"],
  ["en splendor la petrol theernduchu", "fuel", "bike"],
  ["பெட்ரோல் தீர்ந்துடுச்சு பைக்", "fuel", "bike"],
  ["கார்ல டீசல் இல்ல", "fuel", "car"],
];

export const TOWING: Utterance[] = [
  ["car breakdown aayiduchu tow pannanum", "towing", "car"],
  ["car brake down aayiduchu", "towing", "car"],
  ["car break down aagiduchu", "towing", "car"],
  ["my car broke down", "towing", "car"],
  ["i need a tow for my car", "towing", "car"],
  ["i need a toe truck for my car", "towing", "car"],
  ["towing venum car ku", "towing", "car"],
  ["toeing venum lorry ku", "towing", "commercial"],
  ["car accident aayiduchu", "towing", "car"],
  ["car crane venum", "towing", "car"],
  ["lorry nikkudhu nagaradhu", "towing", "commercial"],
  ["i need a tow for my two wheeler", "towing", "bike"],
  ["two wheeler tow pannanum", "towing", "bike"],
  ["கார் பிரேக் டவுன்", "towing", "car"],
];

export const LOCKOUT: Utterance[] = [
  ["car key ulla maattikichu", "lockout", "car"],
  ["car saavi ulla vechu lock panniten", "lockout", "car"],
  ["car chaavi kaanom", "lockout", "car"],
  ["car savi ulla maattikichu", "lockout", "car"],
  ["i locked my keys in the car", "lockout", "car"],
  ["my car keys are locked inside", "lockout", "car"],
  ["lost my bike key", "lockout", "bike"],
  ["car door open aagala key ulla", "lockout", "car"],
  ["கார் சாவி உள்ள மாட்டிக்கிச்சு", "lockout", "car"],
];

export const MECHANICAL: Utterance[] = [
  ["bike engine la irundhu smoke varudhu", "mechanical", "bike"],
  ["bike engine la pugai varudhu", "mechanical", "bike"],
  ["car engine overheat aayiduchu", "mechanical", "car"],
  ["car romba heat aagudhu", "mechanical", "car"],
  ["car engine sound varudhu", "mechanical", "car"],
  ["bike chain aruthuduchu", "mechanical", "bike"],
  ["bike chain kazhandiduchu", "mechanical", "bike"],
  ["bike clutch wire cut aayiduchu", "mechanical", "bike"],
  ["bike clutch problem", "mechanical", "bike"],
  ["car brake pidikkala", "mechanical", "car"],
  ["bike gear vizhala", "mechanical", "bike"],
  ["car la oil leak aagudhu", "mechanical", "car"],
  ["bike accelerator cable cut", "mechanical", "bike"],
  ["car radiator la water leak", "mechanical", "car"],
  ["en bike ku mechanic venum", "mechanical", "bike"],
  ["பைக் இன்ஜின்ல புகை வருது", "mechanical", "bike"],
];

export const WINCHING: Utterance[] = [
  ["en car kuzhila maattikichu", "winching", "car"],
  ["car kuzhila vizhundhuduchu", "winching", "car"],
  ["car sethula maattikichu", "winching", "car"],
  ["car mud la stuck", "winching", "car"],
  ["my car is stuck in a ditch", "winching", "car"],
  ["lorry pallathula irangiduchu", "winching", "commercial"],
];

export const EV: Utterance[] = [
  ["en ev scooter charge theernduchu", "ev-charging", "ev"],
  ["electric scooter charge illa", "ev-charging", "ev"],
  ["ather charge theernduchu", "ev-charging", "ev"],
  ["my electric car is out of charge", "ev-charging", "ev"],
  ["ev charge zero aayiduchu", "ev-charging", "ev"],
];

export const SOS: Utterance[] = [
  ["emergency car accident aayiduchu", "sos", "car"],
  ["help me please emergency", "sos", undefined],
  ["kaappathunga accident", "sos", undefined],
];

/** A busy road: greetings, "anna", "sir", "one minute", the phone's own noise words, before or around the request. */
export const NOISY: Utterance[] = [
  ["hello hello sir en bike puncture sir", "flat-tire", "bike"],
  ["hello can you hear me my scooter petrol finished", "fuel", "bike"],
  ["anna anna car battery down anna", "battery", "car"],
  ["aah wait one minute my car tyre is flat", "flat-tire", "car"],
  ["sir sir lorry breakdown sir highway la", "towing", "commercial"],
  ["hmm en bike la uh petrol illa", "fuel", "bike"],
  ["excuse me bike puncture aayiduchu inga", "flat-tire", "bike"],
  ["hello resqnow car key ulla maattikichu", "lockout", "car"],
];

/** Words that look close to a service or vehicle but are not one: Thozhan must not jump at them. */
export const TRAPS: Utterance[] = [
  ["two wheeler", null, "bike"],
  ["patrol police vandhaanga", null, undefined],
  ["hello", null, undefined],
  ["carry my bag", null, undefined],
  ["the punch line", null, undefined],
  ["my car broke down near the bus stand", "towing", "car"],
  ["pulsar vandi la petrol illa", "fuel", "bike"],
  ["please send someone fast", null, undefined],
  ["my tired car", null, "car"],
  ["i am at the bike stand", null, undefined],
  ["near the car showroom", null, undefined],
];


/** Written after the word book was tuned, and scored once, to see how well it does on sentences it has never met. */
export const FRESH: Utterance[] = [
  ["anna en motor bike puncture aagiduchu", "flat-tire", "bike"],
  ["en two wheeler tyre la kaathu kammi", "flat-tire", "bike"],
  ["back tyre punchar aagiruchu", "flat-tire", undefined],
  ["car oda front tyre flat", "flat-tire", "car"],
  ["my scooty got punctured near the signal", "flat-tire", "bike"],
  ["en car tyre la nail eriduchu kaathu poyiduchu", "flat-tire", "car"],
  ["tyre blast aayiduchu lorry la", "flat-tire", "commercial"],
  ["ennoda car battery weak aayiduchu", "battery", "car"],
  ["bike battery charge illa start aagala", "battery", "bike"],
  ["car self motor work aagala", "battery", "car"],
  ["my car needs a jumpstart", "battery", "car"],
  ["car start aaga matengudhu sir", "battery", "car"],
  ["vandila petrol thirnjiduchu", "fuel", undefined],
  ["bike petrol theerndhu pochu", "fuel", "bike"],
  ["en car la diesel kaali", "fuel", "car"],
  ["lorry ku diesel venum road la nikkudhu", "fuel", "commercial"],
  ["my bike has no petrol", "fuel", "bike"],
  ["scooter patrol finished", "fuel", "bike"],
  ["en car brakedown aayiduchu highway la", "towing", "car"],
  ["lorry breakdown aagi nikkudhu", "towing", "commercial"],
  ["car tow pannanum garage ku", "towing", "car"],
  ["toe van venum en car ku", "towing", "car"],
  ["car accident aagiduchu yaarukkum adi illa", "towing", "car"],
  ["car saavi ulla vechu door lock aayiduchu", "lockout", "car"],
  ["bike key missing", "lockout", "bike"],
  ["car chavi kaanom", "lockout", "car"],
  ["my car is locked and the keys are inside", "lockout", "car"],
  ["bike engine overheat aagudhu", "mechanical", "bike"],
  ["car engine la irundhu sound varudhu", "mechanical", "car"],
  ["bike clutch cable aruthuduchu", "mechanical", "bike"],
  ["bike chain kazhandu pochu", "mechanical", "bike"],
  ["car brake work aagala", "mechanical", "car"],
  ["car la smoke varudhu", "mechanical", "car"],
  ["car mud la maattikichu", "winching", "car"],
  ["lorry kuzhi la irangiduchu", "winching", "commercial"],
  ["car drain la vizhundhuduchu", "winching", "car"],
  ["en electric bike charge zero", "ev-charging", "ev"],
  ["ola scooter charge theernduchu", "ev-charging", "ev"],
  ["emergency accident aayiduchu please help", "sos", undefined],
  ["hello sir en bike patrol illa sir", "fuel", "bike"],
  ["one minute anna en car battery down", "battery", "car"],
  ["hello hello car puncture hello", "flat-tire", "car"],
  ["hmm hmm lorry breakdown", "towing", "commercial"],
  ["sir en scooty start aagala", "battery", "bike"],
  ["en bullet start aagala", "battery", "bike"],
  ["en jupiter puncture", "flat-tire", "bike"],
  ["en apache petrol illa", "fuel", "bike"],
  ["innova puncture aayiduchu", "flat-tire", "car"],
  ["en activa la petrol theernduchu", "fuel", "bike"],
  ["tata ace breakdown", "towing", "commercial"],
  ["பைக் டயர் பஞ்சர் ஆயிருச்சு", "flat-tire", "bike"],
  ["காருல பெட்ரோல் இல்ல", "fuel", "car"],
  ["லாரி பிரேக் டவுன் ஆயிடுச்சு", "towing", "commercial"],
  ["ஸ்கூட்டி சாவி காணோம்", "lockout", "bike"],
  ["two wheeler la", null, "bike"],
  ["near the petrol bunk", null, undefined],
  ["my brother is coming", null, undefined],
  ["i am near the bus stop", null, undefined],
  ["please hurry", null, undefined],
  ["the tired driver", null, undefined],
];

export const ALL: Array<[string, Utterance[]]> = [
  ["puncture", PUNCTURE], ["battery", BATTERY], ["fuel", FUEL], ["towing", TOWING], ["lockout", LOCKOUT], ["mechanical", MECHANICAL],
  ["winching", WINCHING], ["EV", EV], ["SOS", SOS], ["noisy roadside", NOISY], ["traps", TRAPS], ["fresh, unseen", FRESH],
];
