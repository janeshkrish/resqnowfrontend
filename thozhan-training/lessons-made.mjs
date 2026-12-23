// Lessons that follow a rule, so they are made instead of written: numbers with their units, "not …" sentences,
// and other things that break, run out or get locked and are not a vehicle.
const N = {
  1: "1 one oru onnu ஒரு", 2: "2 two rendu ரெண்டு", 3: "3 three moonu மூணு", 4: "4 four naalu நாலு", 5: "5 five anju அஞ்சு", 6: "6 six aaru ஆறு", 7: "7 seven ezhu ஏழு",
  8: "8 eight ettu எட்டு", 9: "9 nine ombadhu ஒன்பது", 10: "10 ten pathu பத்து", 11: "11 eleven padhinonnu", 12: "12 twelve pannendu பன்னெண்டு", 14: "14 fourteen padhinaalu", 15: "15 fifteen padhinanju பதினஞ்சு",
  18: "18 eighteen", 20: "20 twenty irubadhu இருபது", 25: "25", 30: "30 thirty muppadhu முப்பது", 40: "40 forty naapadhu", 50: "50 fifty ambadhu ஐம்பது", 80: "80 eighty", 100: "100 nooru நூறு",
};
const words = (n) => (N[n] ?? String(n)).split(" ");
const tamil = (word) => /[஀-௿]/.test(word);
const with_ = (n, en, ta) => words(n).flatMap((w) => (tamil(w) ? ta : en).map((unit) => `${w} ${unit}`));

export function numberLessons() {
  const made = {};
  const put = (q, v, lines) => ((made[q] ??= {})[v] ??= []).push(...lines);
  for (const n of Object.keys(N).map(Number)) {
    put("ev-charging.left", n < 5 ? "lt5" : n <= 10 ? "5to10" : "", with_(n, ["percent", "% iruku", "percentage dhaan iruku"], ["பர்சன்ட்", "சதவீதம் இருக்கு"]));
    put("winching.far", n < 5 ? "lt5" : n <= 15 ? "5to15" : "more", with_(n, ["meter", "metres from the road", "meter thalli iruku"], ["மீட்டர்", "மீட்டர் தள்ளி இருக்கு"]));
    if (n <= 15 || n >= 60) put("winching.far", n <= 15 ? "lt5" : "more", with_(n, ["adi", "feet", "adi thooram"], ["அடி"]));
    if (n <= 15) put("winching.far", n < 5 ? "lt5" : "5to15", with_(n, ["steps"], ["ஸ்டெப்"]));
    if (n <= 12) put("battery.age", n < 2 ? "lt2" : n <= 4 ? "2to4" : "gt4", with_(n, ["varusham", "years", "varusham aachu", "years old"], ["வருஷம்", "வருஷம் ஆச்சு"]));
    if (n <= 20) put("battery.age", n < 24 ? "lt2" : "2to4", with_(n, ["maasam", "months", "maasam dhaan aachu"], ["மாசம்", "மாசம் ஆச்சு"]));
    if (n <= 30) put("battery.age", "lt2", with_(n, ["naal", "weeks", "days ago"], ["நாள்"]));
  }
  return made;
}

const cross = (stems, ends) => stems.flatMap((stem) => ends.map((end) => `${stem} ${end}`.trim()));
/** What it is, and what it is not: "it did not fall" is not "it fell". */
export const NOT_LESSONS = {
  "winching.upright": {
    yes: ["saayala", "saayave illa", "vizhala", "vizhave illa", "kavizhala", "kavizhave illa", "keela vizhala", "not fallen", "it has not fallen", "it did not fall", "it didn't fall over", "it is not on its side", "not upside down", "it didn't tip", "it did not tip over", "it did not roll", "not tilted", "no it is standing", "illa nikkudhu", "illa nera dhaan iruku", "illa saayala", "illa kavizhala", "nalla nikkudhu", "nikkudhu saayala", "nindhutu dhaan iruku", "straight ah nikkudhu", "straight ah iruku", "nera nikkudhu vizhala", "standing on four wheels", "standing on its wheels", "it is standing up", "still standing", "all four wheels down", "சாயவே இல்ல", "கவிழவே இல்ல", "விழவே இல்ல", "இல்ல நிக்குது", "இல்ல நேரா இருக்கு", "நல்லா நிக்குது", "நின்னுட்டு தான் இருக்கு", "ஸ்ட்ரெய்ட்டா நிக்குது"],
    no: ["saanjuruchu", "saanju iruku", "saanju pochu", "saanjutu iruku", "oru pakkama saanjuruku", "vizhundhuruchu", "keela vizhundhuruchu", "kavizhndhu pochu", "kavundhuruchu", "thalaikeezha iruku", "urundu pochu", "nikkala saanjuruku", "nera illa", "straight ah illa", "wheel mela illa", "it is not standing", "it is not upright", "not on its wheels", "it has fallen over", "it fell down", "fell on its side", "lying on its side", "lying down", "it tipped over", "it flipped", "it turned over", "it rolled", "it is tilted", "illa saanjuruchu", "illa vizhundhuruchu", "no it fell", "no it is lying down", "சாஞ்சு போச்சு", "சாஞ்சு கிடக்குது", "விழுந்துடுச்சு", "கீழ விழுந்துடுச்சு", "கவிழ்ந்து கிடக்குது", "நேரா இல்ல", "உருண்டு போச்சு"],
  },
  "towing.roll": {
    yes: ["wheel lock aagala", "lock illa nagarudhu", "wheels are not locked", "not stuck it moves", "not jammed", "konjam nagarudhu", "thallina pogudhu", "thallinaa varudhu", "push panna nagarudhu", "it can be moved", "it can roll", "it is rolling", "we pushed it to the side", "orama thalli vechiruken", "naanga thallitom", "neutral la nagarudhu", "neutral works", "free ah suthudhu", "easy ah thallalam", "wheel turns", "all wheels are turning", "தள்ளினா போகுது", "ஓரமா தள்ளி வெச்சிருக்கேன்", "வீல் ஃப்ரீயா இருக்கு", "லாக் ஆகல"],
    no: ["thalla mudiyave illa", "thallinaalum nagarala", "thallinaalum pogala", "push pannaalum nagarala", "konjam kooda asaiyala", "it is not moving", "it is not rolling", "it can't be moved", "cannot be pushed", "we tried pushing it does not move", "neutral ku pogala", "neutral vizhala", "neutral work aagala", "wheel turn aagala", "front wheel jam aagiruku", "the wheel does not turn", "the wheels won't turn", "handbrake release aagala", "steering lock aagiruku nagarala", "தள்ளினாலும் நகரல", "அசையவே இல்ல", "வீல் சுத்தல", "நியூட்ரல் விழல", "வீல் ஜாம்"],
    dk: ["innum paakala", "try pannala", "thalli paakala", "we did not try", "not tried yet", "தள்ளி பாக்கல", "ட்ரை பண்ணல"],
  },
  "flat-tire.tyretype": {
    tubeless: cross(["tube"], ["illa", "illa sir", "kidayadhu", "kedayadhu", "podala", "vekkala", "irukadhu", "varaadhu", "illaadhadhu"]).concat(["no tube", "without tube", "there isn't a tube", "it doesn't have a tube", "it came without a tube", "tube type illa", "not tube type", "tube illa tubeless dhaan", "tyre mattum dhaan tube illa", "டியூப் கெடையாது", "டியூப் போடல"]),
    tube: cross(["tube"], ["iruku", "irukum", "irukku sir", "potruku", "vechuruku", "type dhaan", "ulla dhaan"]).concat(["not a tubeless one", "tubeless kidayadhu", "tubeless illa", "idhu tubeless illa", "no it has a tube", "yes there is a tube", "tube is there inside", "it is not tubeless", "டியூப்லெஸ் இல்ல", "டியூப் போட்டிருக்கு"]),
  },
  "flat-tire.spare": {
    spare: ["stepney iruku nalla iruku", "stepney iruku fit pannunga", "stepney ku kaathu iruku", "spare iruku maathi kudunga", "yes there is a stepney", "stepney is there", "stepney is ready", "i have a stepney with air", "maathi kudunga podhum", "wheel maathunga podhum", "ennoda stepney podunga", "ஸ்டெப்னி நல்லா இருக்கு", "ஸ்டெப்னி போடுங்க"],
    repair: ["stepney iruku aana puncture", "stepney iruku aana kaathu illa", "stepney um pochu", "stepney is there but it is flat", "i have a stepney but no air in it", "spare iruku aana use aagadhu", "stepney vendam puncture ottunga", "maatha vendam ottunga", "don't change it just repair", "no stepney with me", "no spare please repair", "stepney kondu varala", "stepney eduthutu varala", "ஸ்டெப்னி இருக்கு ஆனா காத்து இல்ல", "ஸ்டெப்னி கொண்டு வரல", "மாத்த வேண்டாம் ஒட்டுங்க"],
  },
  "flat-tire.damage": {
    flat: ["kizhiyala kaathu mattum illa", "vedikala kaathu dhaan poiruku", "rim ku onnum aagala", "no damage", "nothing is torn", "it is not torn only flat", "not burst just flat", "air only", "air leak mattum", "mulla kuthiruku avlo dhaan", "aani dhaan kuthiruku", "a nail is in it", "வெடிக்கல காத்து தான் இல்ல", "ஆணி குத்திருக்கு அவ்ளோ தான்"],
    torn: ["tyre romba kizhinjuruku", "tyre full ah pochu", "tyre pathi kizhinjuruku", "tyre rendaa pilandhuruku", "the tyre is torn badly", "tyre has a big tear", "ripped open", "the side of the tyre is cut", "tyre burst completely", "tyre exploded", "tyre thundu thunda aayiduchu", "டயர் வெடிச்சு போச்சு", "டயர் பிஞ்சு போச்சு"],
    rim: ["rim bend", "rim bend aagiruku", "rim adi vaangiruchu", "rim broken", "rim crack", "alloy wheel crack", "alloy bend", "wheel disc valanjuruku", "disc bend", "kuzhila vittu rim valanjuruchu", "the wheel itself is damaged", "wheel round ah illa", "ரிம் பெண்ட்", "அலாய் உடைஞ்சிடுச்சு", "வீல் நெளிஞ்சிருக்கு"],
  },
  "mechanical.drive": {
    yes: ["ota mudiyum aana satham varudhu", "it can be driven", "it can be driven slowly", "i drove it here", "ippo varaikum odudhu", "odudhu problem illa", "yes i can drive it", "it is moving", "it runs but slowly", "ஓடுது ஆனா மெதுவா", "ஓட்ட முடியும்"],
    no: ["ota bayama iruku", "eduka mudiyala", "start eh aagala epdi otradhu", "it can't be driven", "it is not drivable", "not able to drive", "unable to drive", "it doesn't move at all", "oru adi kooda pogala", "vandi asaiyala", "engine on aagala", "no it has stopped", "எடுக்கவே முடியல", "ஒரு அடி கூட போகல"],
  },
  "lockout.what": {
    inside: ["saavi ulla dhaan iruku", "ulla maatikichu", "ulla vechu poottiten", "ulla lock aayiduchu", "inside the vehicle", "it is in the car", "in the dickey", "in the glove box", "in the ignition", "under the seat", "on the seat", "seat kulla iruku", "tholaiyala ulla iruku", "not lost it is inside", "it is not lost", "சீட்டுக்கு அடில இருக்கு", "உள்ள மாட்டிக்கிச்சு", "டிக்கில இருக்கு"],
    lost: ["keela vizhundhu pochu", "keela engayo vizhundhuruchu", "tholanju poiruchu", "kaanama pochu", "kaanama poiduchu", "engaiyo vittuten", "engayo maranthu vechuten", "thedaren kidaikala", "somewhere it fell", "it got lost", "i have lost it", "i left it somewhere", "i misplaced it", "ulla illa tholanjuruchu", "not inside it is lost", "bus la vittuten", "தொலைஞ்சு போச்சு", "காணாம போச்சு", "எங்கயோ விட்டுட்டேன்", "கீழ விழுந்துடுச்சு"],
    broken: ["paadhi ulla paadhi kaila", "half of it is inside the lock", "key two piece aayiduchu", "key cut aayiduchu", "odanju ulla maatikichu", "lock kulla odanjuruchu", "key turn aagala", "saavi thirumba maatudhu", "saavi valanjuruku", "the key won't turn", "key is damaged", "சாவி திரும்ப மாட்டேங்குது", "சாவி வளைஞ்சிடுச்சு", "பாதி சாவி உள்ள"],
    remote: ["remote ku battery illa", "remote battery dead", "remote la light varala", "key iruku remote dhaan work aagala", "lock button work aagala", "press panna thirakala", "the remote battery is dead", "key fob battery is dead", "the button is not working", "car doesn't detect the key", "key not detected nu varudhu", "ரிமோட் பேட்டரி போயிடுச்சு", "ரிமோட் ஒர்க் ஆகல"],
  },
  "winching.where": {
    ditch: ["road pakkathula irukura pallathula", "periya kuzhila", "chinna kuzhila", "drainage la", "drainage kuzhila", "open drain", "canal", "in a canal", "in a hole", "pothole la", "well pakkam pallathula", "saakada", "கால்வாய்", "பெரிய குழியில", "டிரைனேஜ்ல"],
    mud: ["sagadhila", "sagathi la", "sethulaye", "kali mannula", "mannu la", "eera mannula", "beach manal la", "beach sand", "kadarkarai manal la", "wet mud", "muddy road", "slushy road", "farm mud", "nel vayal la", "vayalla", "thottathu mannula", "paddy field", "கடற்கரை மணல்ல", "ஈர மண்ணுல", "வயல்ல"],
    water: ["thanni ulla", "water la", "vella thanni la", "subway la thanni", "subway thanni la", "bridge keela thanni la", "mazhai thanni thengi iruku", "thanni nirambiruku", "in the water", "in a lake", "in a pond", "in a stream", "in flood", "knee deep water", "paalam keela thanni", "வெள்ள தண்ணில", "பாலத்துக்கு கீழ தண்ணில", "ஆத்துல"],
    slope: ["yetthathula", "irakkathula", "irakkam", "sarivula", "sarivaana road la", "malai paadhaila", "malai mela", "hill la", "hill station road", "hairpin bend la", "mountain road", "going up a slope", "going down a slope", "on an incline", "மலை மேல", "மேட்டுல", "இறக்கம்"],
  },
  "winching.far": {
    lt5: ["road ku pakkathula dhaan", "road ottiye iruku", "road oram dhaan", "romba dhooram illa", "dhooram illa", "not far", "not very far", "just beside the road", "just off the road", "beside the road", "touching the road", "road mela dhaan", "ரொம்ப தூரம் இல்ல", "ரோட்டுக்கு பக்கத்துல தான்"],
    "5to15": ["konjam dhooram", "konjam thalli iruku", "konjam ulla iruku", "a little far", "a bit away from the road", "between five and fifteen", "oru car length ah vida adhigam", "கொஞ்சம் தூரம்", "கொஞ்சம் தள்ளி இருக்கு"],
    more: ["romba keela iruku", "road la irundhu romba dhooram", "kaattukulla iruku", "vayal nadula iruku", "aazhathula iruku", "very deep", "far from the road", "too far from the road", "more than fifteen metres", "more than twenty metres", "it went far inside", "in the middle of the field", "ரொம்ப தள்ளி இருக்கு", "ரொம்ப கீழ இருக்கு"],
  },
  "ev-charging.left": {
    "0": ["charge full ah poiduchu", "charge over", "charge mudinjuruchu", "display kooda varala", "zero kaatudhu", "zero dhaan", "switched off completely", "no charge at all", "no charge left", "it is empty", "battery is empty", "சார்ஜ் முடிஞ்சிடுச்சு", "ஜீரோ காட்டுது"],
    lt5: ["less than five", "under five percent", "below five percent", "almost zero", "nearly empty", "innum konjam dhaan", "anju ku keela", "anju percent kooda illa", "red la iruku", "அஞ்சுக்கு கீழ", "கொஞ்சம் தான் இருக்கு"],
    "5to10": ["five to ten percent", "between five and ten", "pathu ku keela", "less than ten", "below ten percent", "around eight percent", "ettu ombadhu percent", "பத்துக்கு கீழ"],
  },
  "battery.battery_scope": {
    auxiliary: ["chinna battery dhaan", "small battery", "the smaller one", "chinna battery dead", "low voltage", "low voltage one", "the 12 volt one", "12 volt dhaan", "not the main battery the small one", "main battery illa chinnadhu", "lights and horn battery", "accessory battery", "சின்ன பேட்டரி தான்", "மெயின் இல்ல சின்னது"],
    traction: ["periya battery dhaan", "big battery", "bigger one", "the bigger one", "main battery dhaan", "high voltage", "high voltage one", "main drive battery", "charge podra battery", "the battery we charge", "the one we charge at home", "not the small one the main one", "chinnadhu illa main battery", "பெரிய பேட்டரி தான்", "சார்ஜ் போடுற பேட்டரி"],
  },
  "mechanical.mechanical_scope": {
    chassis: ["wheel side problem", "brake side problem", "wheel aadudhu", "wheel wobble aagudhu", "brake weak ah iruku", "brake satham", "brakes", "wheels", "the brakes", "the wheels", "shock pochu", "suspension pochu", "suspension problem", "வீல் ஆடுது", "பிரேக் பிடிக்கல", "சஸ்பென்ஷன் போச்சு"],
    "ev-system": ["electrical", "electric problem", "electrical side", "motor side", "motor pochu", "motor work aagala", "motor suthala", "controller pochu", "wire problem", "wire arundhuruchu", "display off", "screen varala", "software problem", "error kaatudhu", "error code on the screen", "throttle work aagala", "மோட்டார் ஓடல", "கண்ட்ரோலர் போச்சு", "எலக்ட்ரிக்கல் பிரச்சனை"],
  },
  "battery.symptom": {
    dead: ["endha sathamum illa", "satham eh varala", "light eh varala", "light kooda varala", "onnume work aagala", "no lights at all", "no sound at all", "no power at all", "completely dead", "it does nothing", "லைட்டே வரல", "எந்த சத்தமும் இல்ல"],
    click: ["tik nu varudhu", "tik tik tik", "tak tak", "kat kat satham", "clicks", "clicking", "one click and nothing", "it clicks once", "ஒரு டிக் சத்தம்", "கட் கட்னு வருது"],
    slow: ["romba medhuva suthudhu", "izhuthu izhuthu suthudhu", "self izhukudhu", "suthi suthi ninnududhu", "slow ah crank aagudhu", "slow cranking", "it turns slowly", "it tries but does not start", "it almost starts", "start aagi udane ninnududhu", "இழுத்து இழுத்து சுத்துது", "ஸ்டார்ட் ஆகி நின்னுடுது"],
    lights: ["light ok engine start aagala", "light nalla eriyudhu start dhaan aagala", "lights are fine but it won't start", "lights come on but no start", "lights work", "horn adikudhu start aagala", "display varudhu start aagala", "music system work aagudhu start aagala", "லைட் நல்லா எரியுது ஸ்டார்ட் ஆகல", "ஹாரன் அடிக்குது ஸ்டார்ட் ஆகல"],
  },
  "towing.why": {
    breakdown: ["odittu irundhuchu thideernu ninnuduchu", "running la off aayiduchu", "running la ninnuduchu", "it died on the road", "it stopped on the way", "it switched off while running", "it broke down", "pogumbodhu ninnuduchu", "போகும்போது நின்னுடுச்சு", "ரன்னிங்ல ஆஃப் ஆயிடுச்சு"],
    accident: ["vandi adi vaangiruku", "adi pattu iruku vandi ku", "idi vaangiruchu", "lorry idichiduchu", "signal la idichutaanga", "i hit another car", "i hit a divider", "hit the median", "divider la idichuten", "it got hit", "டிவைடர்ல இடிச்சிட்டேன்", "லாரி இடிச்சிடுச்சு"],
    nostart: ["start eh aagala", "start panna start aagala", "start pannaalum aagala", "no start", "not able to start", "unable to start it", "self adichalum start aagala", "ஸ்டார்ட்டே ஆகல", "ஸ்டார்ட் பண்ண முடியல"],
    other: ["accident um illa breakdown um illa", "vandi nalla dhaan iruku vera edathuku konduponum", "vera ooruku maathanum", "vandi vithuten anuppanum", "house shifting", "moving to another town", "i sold it", "i bought it and need to bring it home", "deliver it to the buyer", "just transport", "it works but i want to send it", "வண்டி நல்லா இருக்கு வேற ஊருக்கு அனுப்பணும்", "வண்டிய வித்துட்டேன் அனுப்பணும்"],
  },
};

const THINGS = "phone|mobile|laptop|computer|tv|fridge|washing machine|fan|house|veedu|room|office|shop|kadai|cupboard|bag|locker|gas stove|cylinder|ac veetla|motor pump|grinder|inverter|watch|torch|headset|speaker|camera|cycle|generator|gate|bathroom".split("|");
const TROUBLES = "{x} start aagala|{x} work aagala|my {x} is not working|{x} battery low|{x} battery pochu|{x} charge illa|{x} charge theernduchu|{x} saavi kaanom|{x} key ulla maatikichu|i lost my {x} key|{x} lock aayiduchu|{x} odanju pochu|my {x} is broken|{x} la thanni leak aagudhu|{x} la current illa|{x} repair pannanum|{x} mechanic venum|{x} on aagala|my {x} won't turn on|{x} tholanju pochu".split("|");
/** Things that are not vehicles, each with everyday trouble: [thing, sentences]. */
export const OTHER_THINGS = THINGS.map((thing, i) => [thing, TROUBLES.filter((_, j) => (i + j) % 3 !== 0).map((line) => line.replace("{x}", thing))]);
