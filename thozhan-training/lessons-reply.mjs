// Answers to Thozhan's questions: service.question → option → ways of saying it. teach.mjs checks every id against the form.
const lines = (text) => text.split("|").map((line) => line.trim()).filter(Boolean);
const each = (entry) => Object.fromEntries(Object.entries(entry).map(([key, text]) => [key, lines(text)]));
const DK = "theriyala | enaku theriyala | sariya theriyala | theriyadhu | theriyalaye | adhu theriyala anna | i don't know | not sure | no idea | i am not sure | can't say | i have no clue | maybe | paakala | naan gavanikala | தெரியல | எனக்கு தெரியல | சரியா தெரியல | தெரியாது | neengale paarunga | neenga vandhu paarunga | you check and tell me | mechanic paathu sollattum";

/** "I don't know" is the same answer to every question that offers it, so it never stands for "not an answer". */
export const DONT_KNOW = new Set(lines(DK));

export const REPLY = {
  "flat-tire.tyretype": each({
    tubeless: "does not have tube | doesn't have any tube | it has no tube | they said there is no tube | tube illai | tube illanga | tube illa sir | ulla edhuvum illa | tube eh kedayadhu | tube irukadhu | tube vechu illa | டியூப் இல்லங்க | டியூப் இருக்காது | tubeless | tubeless dhaan | tubeless tyre | tube illa | tube illadha tyre | tube illaama varum | ulla tube irukkadhu | tube kedayadhu | tube podala | there is no tube | no tube inside | it does not have a tube | tubeless i think | new model tubeless | tube vekkala | டியூப்லெஸ் | டியூப் இல்ல | டியூப் கிடையாது | உள்ள டியூப் இருக்காது",
    tube: "tube irukunga | tube vechuruken | there is a tube | yes tube is there | tube pottu iruku | tube maathi iruken | ulla tube vechuruku | it is a tube one | டியூப் வெச்சிருக்கு | tube | tube tyre | tube dhaan | tube iruku | tube irukura tyre | ulla tube irukum | tube vecha tyre | tube potta tyre | with tube | it has a tube | has a tube inside | normal tube tyre | old type with tube | pazhaya tyre tube dhaan | tube type | tubeless illa tube dhaan | not tubeless | டியூப் டயர் | டியூப் இருக்கு | டியூப் தான் | உள்ள டியூப் இருக்கு",
    dk: DK,
  }),
  "flat-tire.tyre": each({
    front: "munnadi | munnadi tyre | munnadi wheel | mun pakkam | mun tyre | front | front tyre | front wheel | the front one | munnaala irukuradhu | munnadi ulladhu | handle pakkam | முன்னாடி | முன் டயர் | முன்னாடி வீல் | முன் சக்கரம்",
    rear: "pinnadi | pinnadi tyre | pinnadi wheel | pin pakkam | pin tyre | back | back tyre | back wheel | rear | rear tyre | the back one | pinnaala irukuradhu | pinnadi ulladhu | behind | the wheel at the back | chain pakkam wheel | பின்னாடி | பின் டயர் | பின்னாடி வீல் | பின்னால உள்ளது",
    fl: "front left | left front | munnadi left | munnadi idadhu | munnadi idadhu pakkam | passenger side front | front passenger side | left side munnadi tyre | front la left | முன்னாடி லெஃப்ட் | முன் இடது",
    fr: "front right | right front | munnadi right | munnadi valadhu | munnadi valadhu pakkam | driver side munnadi | driver seat side front tyre | front driver side | right side munnadi | driver pakkam munnadi | முன்னாடி ரைட் | முன் வலது",
    rl: "back left | rear left | left back | pinnadi left | pinnadi idadhu | pinnadi idadhu pakkam | passenger side back | left side pinnadi tyre | back la left | பின்னாடி லெஃப்ட் | பின் இடது",
    rr: "back right | rear right | right back | pinnadi right | pinnadi valadhu | pinnadi valadhu pakkam | driver side back | driver side pinnadi | right side pinnadi tyre | back la right | பின்னாடி ரைட் | பின் வலது",
  }),
  "flat-tire.spare": each({
    spare: "stepney vechuruken | stepney nalla iruku | spare wheel iruku podunga | ennoda kitta iruku | i have it with me | spare is good | the spare is fine | ஸ்டெப்னி வெச்சிருக்கேன் | iruku | aama iruku | stepney iruku | spare iruku | extra tyre iruku | dickey la iruku | dickey la stepney iruku | vandi la stepney iruku | adha maathidunga | adha podunga | stepney ya maathunga | stepney fit pannunga | yes | yes i have | i have one | i have a spare | there is a spare tyre | yes in the boot | it is in the back | fit the spare wheel | just change the wheel | aama | iruku maathi kudunga | இருக்கு | ஸ்டெப்னி இருக்கு | டிக்கில இருக்கு | ஆமா இருக்கு | அத மாத்துங்க",
    repair: "does not have a spare | doesn't have one | there is no spare | stepney kedayadhu | stepney vechu illa | stepney veetla iruku | stepney kadan kuduthuten | i left the spare at home | stepney use panna mudiyadhu | ஸ்டெப்னி கிடையாது | ஸ்டெப்னி வீட்ல இருக்கு | illa | stepney illa | spare illa | extra tyre illa | kondu varala | edhuvum illa | stepney yum puncture | stepney la yum kaathu illa | adhulayum kaathu illa | adhuvum poiduchu | puncture ottunga | ottidunga | patch podunga | repair pannunga | idhaye sari pannunga | no | no i don't have | i don't have one | no spare | the spare is also flat | spare is also damaged | repair this one | please repair the puncture | patch it | bike la stepney irukadhu | இல்ல | ஸ்டெப்னி இல்ல | பஞ்சர் ஒட்டுங்க | இதையே சரி பண்ணுங்க | அதுலயும் காத்து இல்ல",
  }),
  "flat-tire.damage": each({
    flat: "kizhiyala | edhuvum kizhiyala | rim nalla iruku | not torn | no cut | rim is okay | kaathu irangiruku avlo dhaan | chinna puncture | small puncture | கிழியல காத்து மட்டும் | kaathu mattum dhaan poiruku | verum kaathu dhaan illa | kaathu illa avlo dhaan | vera damage illa | tyre nalla iruku kaathu dhaan illa | flat mattum | just flat | only the air is gone | only flat | no damage only air | looks normal but flat | the tyre is fine just no air | puncture mattum | saadharana puncture | காத்து மட்டும் இல்ல | காத்து தான் போயிடுச்சு | வேற ஒன்னும் இல்ல | டயர் நல்லா இருக்கு",
    torn: "not repairable it is torn | puncture illa kizhinjiruku | tyre la periya otta | tyre pilandhuruchu | tyre split aagiruku | wire theriyudhu tyre la | பிளந்துடுச்சு | kizhinjiruku | kizhinju pochu | tyre kizhinjuruchu | vedichuruku | vedichu kizhinjuruku | ottai periya ottai | side la kizhinjiruku | vettu vizhundhuruku | cut aagiruku | sidewall cut | it is torn | torn on the side | there is a big cut | big hole | it burst | tyre is in pieces | rubber came out | shredded | கிழிஞ்சிருக்கு | டயர் கிழிஞ்சு போச்சு | பெரிய ஓட்டை | வெடிச்சு கிழிஞ்சிடுச்சு",
    rim: "rim valanjiruku | wheel valanjiruku | wheel nelinjiruku | rim nasungiruku | rim adi vaangiruku | rim odanjiruku | alloy odanjuruku | wheel bend aagiruku | the rim is bent | wheel is bent | bent wheel | the alloy is cracked | rim is damaged | wheel shape has changed | ரிம் வளைஞ்சிருக்கு | வீல் வளைஞ்சிடுச்சு | ரிம் நசுங்கிருக்கு",
  }),
  "battery.battery_scope": each({
    auxiliary: "12v | 12 v battery | lights battery | chinna 12v battery | bonnet kulla irukura chinna battery | the normal small car battery | பன்னெண்டு வோல்ட் | chinna battery | chinnadhu | 12 volt battery | twelve volt | small one | the small battery | auxiliary battery | low voltage battery | light ku horn ku ulla battery | control battery | the one for lights and accessories | சின்ன பேட்டரி | சின்னது",
    traction: "battery that runs the car | vandiya otra battery | the one that runs the motor | motor ku pogura battery | the one under the floor | range kudukura battery | வண்டிய ஓட்டுற பேட்டரி | periya battery | periyadhu | main battery | the main one | the big battery | drive battery | traction battery | vandi ota battery | motor battery | high voltage battery | the battery that drives the car | மெயின் பேட்டரி | பெரிய பேட்டரி",
    unknown: DK,
  }),
  "battery.symptom": each({
    dead: "onnum aagala | onnume aagala | onnum varala | sathame illa | satham light edhuvum illa | light um illa satham um illa | full dead | amaidhiya iruku | nothing | nothing happens | nothing at all | no sound no light | no response | totally dead | silent | complete ah off | uyire illa | ஒன்னும் ஆகல | சத்தமே இல்ல | ஒன்னுமே வரல | லைட்டும் இல்ல சத்தமும் இல்ல",
    click: "tik tik satham | tik tik nu varudhu | tak tak satham varudhu | tak nu satham mattum | click click | clicking sound | it just clicks | clicks but does not start | katak nu satham | ticking noise | tik nu oru satham | டிக் டிக் சத்தம் | டக் டக்னு சத்தம் வருது",
    slow: "medhuva suthudhu | self medhuva edukudhu | engine suthudhu aana start aagala | start aaga try pannudhu | start aagi off aagudhu | start aagi ninnududhu | weak ah suthudhu | self weak ah iruku | it cranks slowly | engine tries then stops | cranks but won't start | starts and dies | turns over but does not catch | very weak | konja neram odi ninnududhu | மெதுவா சுத்துது | ஸ்டார்ட் ஆகி ஆஃப் ஆகுது | ட்ரை பண்ணுது ஆனா ஸ்டார்ட் ஆகல",
    lights: "light mattum eriyudhu | light eriyudhu start aagala | light varudhu engine varala | dashboard light mattum varudhu | meter light eriyudhu self edukala | horn light ok start illa | lights work but no start | only the lights come on | lights are on but the engine does nothing | dashboard is on but it won't start | headlight eriyudhu aana engine suthala | லைட் மட்டும் எரியுது | லைட் வருது ஸ்டார்ட் ஆகல",
  }),
  "battery.need": each({
    jump: "jump start | jump start podhum | jump start pannunga | cable pottu start pannunga | cable kuduthu start panni kudunga | vera vandi la irundhu current kudunga | start panni kudutha podhum | just start it for me | just a jump | give it a boost | help me start it | connect the cables | ippo start aana podhum | ஜம்ப் ஸ்டார்ட் போதும் | ஸ்டார்ட் பண்ணி கொடுங்க | கேபிள் போட்டு ஸ்டார்ட் பண்ணுங்க",
    new: "pudhu battery | pudhu battery venum | battery maathidunga | battery ya maathunga | maathidalam | pudhusu podunga | vera battery podunga | new battery | change the battery | replace it | i want a new one | replace the battery | battery pazhasu maathanum | புது பேட்டரி | பேட்டரி மாத்துங்க | புதுசு போடுங்க",
    dk: DK + " | edhu thevaiyo pannunga | whatever is needed | you decide | neenga sollunga edhu nalladhu",
  }),
  "battery.age": each({
    lt2: "pudhusa potten | konja naal dhaan aachu | rendu maasam dhaan | just replaced it | replaced it recently | it is a new battery | warranty la iruku | ரெண்டு மாசம் தான் ஆச்சு | oru varusham | oru varusham aachu | oru varusham kooda aagala | ippo dhaan vaanginen | pudhu battery dhaan | pudhusu dhaan | aaru maasam | moonu maasam | ettu maasam aachu | pona maasam maathinen | pona varusham maathinen | last year | bought it last year | six months | few months | one year | less than two years | it is new | recently changed | this year | ஒரு வருஷம் | புதுசு தான் | ஆறு மாசம் | போன வருஷம் மாத்தினேன்",
    "2to4": "rendu varusham | moonu varusham | naalu varusham | rendu varusham aachu | moonu varusham irukum | rendu moonu varusham | two years | three years | four years | about three years | two or three years | 2 years | 3 years | 4 years aachu | ரெண்டு வருஷம் | மூணு வருஷம் | நாலு வருஷம்",
    gt4: "maathave illa | not changed till now | never replaced | idhuvaraikum maathala | company la vandha battery | the battery that came with the car | romba naal aachu maathi | over five years | மாத்துனதே இல்ல | anju varusham | aaru varusham | ezhu varusham | pathu varusham | anju varusham ku mela | romba pazhasu | romba varusham aachu | vandi vaangunadhula irundhu maathala | first la irundhu adhe battery | never changed it | original battery | five years | six years | seven years | more than five years | very old | it is really old | 5 years | 8 varusham | அஞ்சு வருஷம் | ரொம்ப பழசு | மாத்தவே இல்ல",
    dk: DK,
  }),
  "mechanical.help": each({
    inspect: "inga | inga vaanga | inga ye paarunga | inga vandhu paarunga | vandhu check pannunga | mechanic anuppunga | mechanic inga varattum | inga ye sari pannunga | spot la pannunga | check it here | come here and look | repair it here | send a mechanic here | fix it here | have a look first | mudhalla paarunga | இங்க வாங்க | இங்கயே பாருங்க | வந்து பாருங்க | மெக்கானிக் அனுப்புங்க",
    tow: "garage ku | garage ku kondu ponga | shed ku kondu ponga | workshop ku eduthutu ponga | service center ku kondu ponga | showroom ku kondu ponga | kondu ponga | eduthutu ponga | thookitu ponga | take it to a garage | take it to the workshop | take it to the service centre | tow it | tow it to the garage | bring it to your garage | கேரேஜுக்கு கொண்டு போங்க | ஷெட்டுக்கு எடுத்துட்டு போங்க | ஒர்க்ஷாப்புக்கு கொண்டு போங்க",
  }),
  "mechanical.mechanical_scope": each({
    chassis: "wheel | brake | wheel la satham | brake problem | suspension | shock absorber | wheel bearing | brake pidikala | wheels and brakes | suspension noise | tyre pakkam satham | வீல் | பிரேக் பிரச்சனை | சஸ்பென்ஷன்",
    "ev-system": "motor | motor problem | motor odala | controller | controller problem | wiring | display work aagala | electrical problem | motor satham varudhu | power cut aagudhu | the motor is not running | display is blank | electrical fault | மோட்டார் பிரச்சனை | வயரிங் | டிஸ்ப்ளே வரல",
    unknown: DK,
  }),
  "mechanical.issue": each({
    nostart: "start aagala | start aaga maatudhu | start panna mudiyala | won't start | it does not start | not starting | ஸ்டார்ட் ஆகல | ஸ்டார்ட் ஆக மாட்டேங்குது",
    heat: "romba soodu | heat aagudhu | engine soodu aagudhu | overheat | too hot | overheating | temperature mela poiduchu | temperature is high | soodu thaanga mudiyala | சூடு ஆகுது | ரொம்ப ஹீட்",
    noise: "satham varudhu | vidhyasamaana satham | kara kara nu satham | tok tok satham | engine la satham | strange sound | rattling | grinding noise | knocking sound | it makes a noise | சத்தம் வருது | ஏதோ சத்தம்",
    light: "light eriyudhu dashboard la | warning light | engine light varudhu | red light varudhu | check engine light | a light is on in the dashboard | yellow light meter la | வார்னிங் லைட் | இன்ஜின் லைட் எரியுது",
    smoke: "pugai varudhu | pugaiya varudhu | karuppu pugai | vellai pugai | smoke | smoke is coming | white smoke | black smoke | புகை வருது | புகையா இருக்கு",
    brakes: "brake pidikala | brake pidikka maatudhu | brake adicha nikkala | brake weak | brake fail | brakes not working | brakes are weak | brake pedal loose | பிரேக் பிடிக்கல | பிரேக் பிரச்சனை",
    gears: "gear vizhala | gear maathala | gear maatikichu | gear stuck | can't change gear | gears are not shifting | gear problem | கியர் விழல | கியர் மாட்டிக்கிச்சு",
    leak: "oil ozhugudhu | thanni ozhugudhu | keela edho sottudhu | oil sottudhu | leak aagudhu | oil leak | water leak | something is dripping | coolant leak | ஆயில் ஒழுகுது | தண்ணி ஒழுகுது",
    other: "vera edho | vera problem | vera edho prachanai | something else | none of these | idhula edhuvum illa | வேற ஏதோ | இதுல எதுவும் இல்ல",
  }),
  "mechanical.drive": each({
    yes: "ota mudiyudhu | konjam pogudhu | medhuva pogudhu | still driving it | it goes slowly | can move | ஓட்ட முடியுது | otalam | medhuva otalam | mella ota mudiyum | konjam ota mudiyum | odudhu | odudhu aana medhuva | konja dhooram pogum | aama | yes | yes slowly | i can drive slowly | it moves slowly | it still runs | drivable | can go a little | pakkathula varaikum pogum | ஓட்டலாம் | மெதுவா ஓட்டலாம் | ஓடுது | கொஞ்சம் ஓட்ட முடியும்",
    no: "ota koodadhu | ota vendam nu sonnanga | ota mudiyave illa | does not run | does not move | it is not going | can't move it | ஓட்டவே முடியல | ota mudiyala | ota mudiyaadhu | odave illa | odala | nagarala | nagara maatudhu | ninnuduchu | asaiyala | otta bayama iruku | illa | no | can't drive | cannot be driven | not moving | it is stuck | it won't move | not safe to drive | i am afraid to drive it | வண்டி ஓடல | ஓட்ட முடியல | நகரல | ஓட்ட முடியாது | நகரவே இல்ல",
  }),
  "fuel.fuel": each({
    petrol: "petrol | petrol dhaan | petrol vandi | petrol podunga | petrol venum | normal petrol | it is petrol | petrol engine | பெட்ரோல் | பெட்ரோல் வண்டி",
    diesel: "diesel | diesel dhaan | diesel engine | diesel podunga | diesel venum | it runs on diesel | diesel car | டீசல் | டீசல் வண்டி | டீசல் தான்",
    cng: "cng | cng vandi | gas | gas vandi | gas la odum | gas la dhaan odudhu | it runs on gas | cng dhaan | cylinder vecha vandi | சிஎன்ஜி | கேஸ் வண்டி | கேஸ்ல ஓடும்",
  }),
  "lockout.what": each({
    inside: "kulla iruku | kulla maatikichu | saavi ignition la iruku | still in the ignition | inside only | வண்டி உள்ள இருக்கு | ulla iruku | ulla dhaan iruku | ulla vittuten | vandi kulla iruku | car kulla iruku | seat mela iruku | dashboard mela iruku | ignition la ye iruku | dickey kulla iruku | seat adila iruku | kannadi vazhiya theriyudhu | it is inside | inside the car | locked inside | i can see it on the seat | in the boot | left it inside | உள்ள இருக்கு | உள்ள தான் இருக்கு | சீட் மேல இருக்கு | கார் உள்ள இருக்கு",
    lost: "engayo vizhundhuruchu | thedi paathuten illa | keela pottuten kidaikala | cannot find | it is gone | i don't know where it is | somebody took it | எங்க வெச்சேன்னு தெரியல | kaanom | kaanala | tholanjiruchu | tholachuten | tholanju pochu | miss aayiduchu | enga vechen nu theriyala | keela vizhundhuruchu | kidaikala | yaaro eduthutanga | lost | i lost it | it is missing | can't find it | i dropped it | it fell somewhere | stolen | காணோம் | தொலைஞ்சிடுச்சு | தொலைச்சிட்டேன் | கிடைக்கல | எங்கயோ விழுந்துடுச்சு",
    broken: "snapped | the key snapped | cracked | key rendaa odanjuruchu | the head of the key came off | சாவி உடைஞ்சிருச்சு | odanjuruchu | odanju pochu | key odanjuruku | paadhi odanju ulla iruku | lock la maatikichu | key sikkikichu | suthala key | valanjuruchu key | broken | it broke | half is in the lock | key broke inside the lock | stuck in the lock | it won't turn | bent key | உடைஞ்சிடுச்சு | பாதி உள்ள உடைஞ்சிடுச்சு | லாக்ல மாட்டிக்கிச்சு",
    remote: "remote work aagala | remote amukuna onnum aagala | remote battery pochu | button work aagala | smart key work aagala | sensor work aagala | key iruku aana thirakala remote | remote is dead | the fob does not work | remote not responding | button does nothing | keyless entry failed | ரிமோட் வேலை செய்யல | பட்டன் அமுக்கினா திறக்கல",
  }),
  "winching.where": each({
    ditch: "pallam dhaan | road side kuzhi | kaalvaai | canal kulla | pit | trench | manhole | gutter | பள்ளம் | கால்வாய்ல | ரோடு ஓர குழி | kuzhi | kuzhila | kuzhi la | pallam | pallathula | road orama pallam | vaikaal la | vaaikaal | drain la | saakadai la | ditch | in a ditch | in a pit | in the drain | side canal | a hole | குழி | குழியில | பள்ளத்துல | வாய்க்கால்ல | சாக்கடைல",
    mud: "sethukulla | sethu la | mannula | mann kulla | uzhudha mannu | muddy ground | muddy field | loose sand | சேத்துல சிக்கிடுச்சு | மண்ணுல | சேத்துக்குள்ள | சகதி | sethula | sethu | sagadhi | chagadhi la | manal la | manal | kali mannu | eera mannu | vayal la | mud | in mud | sand | in the sand | soft soil | wet soil | clay | சேத்துல | சேறு | மணல்ல | களிமண்ல | சகதில",
    water: "thanni kulla | mazhai vellam | odaila | nadhila | aaru | eri la | lake | stream | rain water | water logging | ஓடைல | ஏரில | தண்ணிக்குள்ள | thanni la | thanni | mazhai thanni la | vellam | vellathula | aathula | kulathula | odai la | thanni thengi iruku | water | in water | flood water | flooded road | in the river | in a pond | தண்ணில | வெள்ளத்துல | குளத்துல | மழை தண்ணில",
    slope: "keezh pakkama irangudhu | kundru la | malaila | incline | slanting road | hill road | ஏத்தம் | மேட்டுல | yethathula | yetram | sarivu | iraakathula | malai road la | medu | mettula | ghat road | slope | on a slope | downhill | uphill | on the hill | steep road | சரிவுல | ஏத்தத்துல | இறக்கத்துல | மலை ரோட்ல",
  }),
  "winching.upright": each({
    yes: "nalla dhaan nikkudhu | saayave illa | not fallen | it is upright | vizhala | விழல | சாயவே இல்ல | nikkudhu | nera nikkudhu | nera dhaan iruku | wheel mela dhaan iruku | naalu wheel layum nikkudhu | saayala | kavizhala | aama | yes | yes it is standing | standing straight | on its wheels | all wheels are on the ground | it did not fall | upright | நிக்குது | நேரா நிக்குது | சாயல | கவிழல | வீல் மேல தான் இருக்கு",
    no: "fallen | it has fallen | saanjuduchu | one side is in the air | rendu wheel mela iruku | not standing | nikkala | நிக்கல | saanjiruchu | saanju kidakudhu | kavizhndhuruchu | kavundhu kidakudhu | thalaikeezha kidakudhu | oru pakkam saanjuruku | pakkavaatula kidakudhu | vizhundhu kidakudhu | illa | no | it fell over | it is on its side | upside down | it has toppled | overturned | it rolled over | tilted to one side | சாஞ்சிடுச்சு | கவிழ்ந்துடுச்சு | தலைகீழா கிடக்குது | ஒரு பக்கமா சாஞ்சிருக்கு",
  }),
  "winching.far": each({
    lt5: "pakkathula dhaan | road pakkathula | road orathula ye | road kitta | kitta dhaan | rendu adi | moonu adi | rendu meter | moonu meter | oru naalu adi | very close | next to the road | near the road | right at the edge | two metres | three steps | one metre | பக்கத்துல தான் | ரோடு ஓரத்துல | கிட்ட தான் | ரெண்டு மீட்டர் | மூணு அடி",
    "5to15": "pathu meter | ettu meter | oru pathu meter irukum | ten metres | about ten metres | eight steps | twelve metres | seven or eight metres | 10 meter | 8 meter | பத்து மீட்டர் | எட்டு மீட்டர்",
    more: "romba dhooram | romba thalli iruku | romba ulla iruku | irubadhu meter | ambadhu meter | nooru adi | road la irundhu dhooram | keela romba aazhathula | far away | very far | far inside | twenty metres | fifty metres | it is deep down | a long way from the road | ரொம்ப தூரம் | ரொம்ப உள்ள போயிடுச்சு | இருபது மீட்டர் | ஐம்பது மீட்டர்",
  }),
  "towing.why": each({
    breakdown: "breakdown | thideernu ninnuduchu | odumbodhu ninnuduchu | vazhila ninnu pochu | off aagiruchu | engine off aayiduchu | odala | breakdown aayiduchu | it stopped suddenly | it stopped while driving | it just stopped | engine died while driving | broke down | nadu vazhila off | திடீர்னு நின்னுடுச்சு | ஓடும்போது நின்னுடுச்சு | பிரேக்டவுன்",
    accident: "accident | accident aayiduchu | idichiduchu | idichutaanga | mothiruchu | mothitaanga | vera vandi mothiruchu | bus idichiruchu | marathula mothiten | it was hit | someone hit me | crashed | i hit a wall | collision | another car hit me | விபத்து | இடிச்சிட்டாங்க | மோதிடுச்சு | ஆக்சிடென்ட்",
    nostart: "start aagala | start aaga maatudhu | start aagave illa | self edukala | kaalai la irundhu start aagala | won't start | not starting | it does not start | can't start it | engine won't crank | ஸ்டார்ட் ஆகல | ஸ்டார்ட் ஆக மாட்டேங்குது | செல்ஃப் எடுக்கல",
    other: "vera edho | vera kaaranam | vera edathuku maathanum | vandiya vera oorukku kondu poganum | veedu maathurom | service ku kudukanum | vaangina vandiya eduthutu poganum | something else | other reason | just need to move it | shifting house | sold the vehicle need to send it | no problem just transport | வேற காரணம் | வேற இடத்துக்கு மாத்தணும் | வேற ஊருக்கு கொண்டு போகணும்",
  }),
  "towing.roll": each({
    yes: "suthudhu | wheel nalla suthudhu | wheel free ah iruku | the wheels are turning | the wheels are free | it moves when pushed | push panna pogudhu | yes it can roll | ஆமா நகருது | சுத்துது | nagarudhu | thallunaa nagarudhu | thalla mudiyudhu | thalla mudiyum | thallalam | wheel suthudhu | neutral la pogudhu | aama | aama nagarudhu | yes | yes it moves | it rolls | wheels turn | can be pushed | we can push it | rolls freely | நகருது | தள்ள முடியுது | தள்ளலாம் | வீல் சுத்துது",
    no: "wheel suthala | push panna mudiyala | konjam kooda nagarala | does not move | the wheels do not turn | wheels are not turning | it doesn't move at all | thalla mudiyadhu | சுத்தல | தள்ளவே முடியல | nagarala | nagara maatudhu | thalla mudiyala | wheel lock aayiduchu | wheel jam | wheel suthala | gear la maatikichu nagarala | brake pudichukichu | asaiyala | asaiya maatudhu | illa | no | it won't move | it does not roll | wheels are locked | wheel is jammed | can't push it | it is stuck | நகரல | நகர மாட்டேங்குது | தள்ள முடியல | வீல் லாக் ஆயிடுச்சு | அசையல",
    dk: DK + " | innum thalli paakala | naan try pannala | haven't tried | didn't push it",
  }),
  "ev-charging.left": each({
    "0": "zero | zero percent | onnum illa | onnume illa | charge eh illa | full ah kaali | suthama kaali | mudinjiruchu | nothing left | fully drained | completely empty | it is dead | 0 percent | சார்ஜே இல்ல | ஜீரோ | முழுசா காலி",
    lt5: "oru percent | rendu percent | moonu percent dhaan | naalu percent | 1 percent | 2 percent | 3 percent | 4 percent | one percent | two percent | below five | romba kammi | konjam dhaan iruku | very little | almost nothing | ரெண்டு பர்சன்ட் | ரொம்ப கம்மி | மூணு பர்சன்ட்",
    "5to10": "anju percent | aaru percent | ezhu percent | pathu percent | 5 percent | 7 percent | 8 percent | 10 percent | seven percent | ten percent | nine percent | அஞ்சு பர்சன்ட் | பத்து பர்சன்ட்",
    dk: DK,
  }),
  "ev-charging.port": each({
    ccs2: "ccs2 | ccs | ccs type | fast charger port | dc fast charging | big port with two pins below | dc charger | சிசிஎஸ்",
    type2: "type 2 | type two | ac type 2 | seven pin round port | type 2 ac charger | டைப் டூ",
    home: "veetu plug | veetla charge podra plug | normal plug | moonu pin | three pin | 3 pin | 15 amp plug | house socket | ordinary plug point | wall socket | veetu switch board la podradhu | வீட்டு பிளக் | மூணு பின்",
    brand: "company charger | company charger dhaan | avanga kudutha charger | own charger | brand charger | ather charger | ola charger | showroom la kudutha charger | the charger that came with it | it has its own connector | கம்பெனி சார்ஜர் | அவங்க கொடுத்த சார்ஜர்",
    dk: DK,
  }),
  "ev-charging.plan": each({
    charge: "inga ye charge podunga | inga charge pannunga | inga vandhu charge pannunga | charge pottu kudunga | konjam charge podunga podhum | charge it here | charge here | bring the charger here | give me some charge | mobile charger kondu vaanga | இங்கயே சார்ஜ் போடுங்க | இங்க வந்து சார்ஜ் பண்ணுங்க",
    tow: "charging station ku kondu ponga | station ku eduthutu ponga | veetuku kondu ponga | kondu ponga | thookitu ponga | take it to a charging station | take it to the charger | tow it | tow it home | take me to a charging point | சார்ஜிங் ஸ்டேஷனுக்கு கொண்டு போங்க | வீட்டுக்கு கொண்டு போங்க",
  }),
  "sos.what": each({
    accident: "accident | accident aayiduchu | idichiduchu | mothiruchu | bus mothiruchu | vandi vandi mothikichu | lorry vandhu idichiruchu | crash | hit by a car | head on collision | skid aagi vizhundhom | விபத்து | மோதிடுச்சு | இடிச்சிடுச்சு",
    breakdown: "vandi ninnuduchu | thideernu ninnuduchu | odala | breakdown | it stopped | engine off aayiduchu | broke down | நின்னுடுச்சு | பிரேக்டவுன்",
    stuck: "maatikichu | kuzhila maatikichu | sethula maatikichu | thanni la maatikichu | pallathula vizhundhuruchu | vellathula maatikitom | stuck | stuck in water | fell in a ditch | stuck in mud | மாட்டிக்கிச்சு | குழியில விழுந்துடுச்சு | தண்ணில மாட்டிக்கிச்சு",
    unsure: DK,
  }),
};

/** Said instead of an answer: Thozhan must not read an answer into it. */
export const NOT_AN_ANSWER = lines(`evlo aagum | evlo kaasu | how much | what is the price | rate sollunga | seekiram vaanga | please come fast | come quickly | hurry up | eppo varuveenga | when will you come | innum evlo neram |
how long | enga irukeenga | where are you | naan highway la iruken | naan bus stand kitta iruken | i am near the signal | i am on the bypass road | hello | hello hello | ketkudha | can you hear me | oru nimisham | one minute | wait pannunga | konjam irunga |
enna kekureenga | what did you say | marubadiyum sollunga | repeat please | puriyala | i don't understand | enna panradhu | what should i do | mazhai varudhu | it is raining | iruttaa iruku | it is dark here | kuzhandhaiyoda iruken | naanga naalu per irukom |
i am with my family | naan thaniya dhaan iruken | bayama iruku | i am scared | phone battery kammi | my phone is dying | nandri | thank you | ok ok | hmm | aah | sari sollunga | tamil la pesunga | speak in english | manager kitta pesanum | call me | enaku call pannunga |
technician number kudunga | payment epdi | cash dhaan iruku | bill venum | office ku late aagudhu | i have to go to work | hospital poganum | en peru kumar | my name is ravi | யாரு பேசுறது | சீக்கிரம் வாங்க | எவ்ளோ ஆகும் | எப்போ வருவீங்க | புரியல | ஒரு நிமிஷம் | ஹலோ | மழை வருது | நான் ஹைவேல இருக்கேன் | கால் பண்ணுங்க`.replace(/\n/g, " "));

/** Questions whose answers sound alike: one is never used to show "not an answer" for another. */
export const ALIKE = [["sos.what", "towing.why", "towing.roll", "winching.where", "winching.upright", "winching.far", "mechanical.issue", "mechanical.drive", "mechanical.mechanical_scope", "battery.symptom", "mechanical.help", "ev-charging.plan", "ev-charging.left", "lockout.what"],
  ["flat-tire.tyretype", "flat-tire.spare", "flat-tire.damage", "flat-tire.tyre"], ["battery.need", "battery.age", "battery.battery_scope", "battery.symptom", "ev-charging.left"]];
