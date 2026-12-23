// What a customer says first. One lesson per line. {v} is a vehicle in English letters ("en bike"), {V} in Tamil script;
// a joined ending is written after a dot: {v.la} "bike la", {V.la} "பைக்ல". teach.mjs fills them in and adds the noise of a road.
const lines = (text) => text.trim().split("\n").map((line) => line.trim()).filter(Boolean);

export const OPEN = {
  "flat-tire": lines(`
{v} puncture
{v} puncture aayiduchu
{v.ku} puncture ottanum
puncture potanum {v.ku}
{v} tyre puncture aagi nikkuren
{v} tyre la kaathu illa
{v} tyre la kaathu kammiya iruku
{v} tyre kaathu poiduchu
{v} wheel la kaathu nikkala
{v} wheel la kaathu poite iruku
kaathu adichalum nikka maatudhu {v}
{v.ku} kaathu pudikanum
tyre ku air podanum
air adikanum {v.ku}
kaathu irangiruchu {v}
{v} tyre la mullu kuthiruchu
tyre la aani eriruchu
aani kuthi puncture {v}
kanaadi kuthi tyre pochu
kambi kuthi wheel la kaathu poiduchu
{v} tyre vedichuduchu
tyre vedichu pochu {v}
tyre burst aayiruchu
{v} tyre kizhinju pochu
tyre la ottai vizhundhuruchu
{v} tyre thatti pochu
wheel thattaiya iruku
{v} pinnadi tyre puncture
{v} munnadi tyre puncture
back wheel la kaathu illa {v}
front wheel kaathu irangiruchu
tube maathi tharanum
tube puncture aayiduchu {v}
tube vedichuruchu
tyre maathanum {v.ku}
stepney maathanum {v.ku}
stepney maathi kudukanum
spare tyre fit pannanum {v}
puncture kaarar venum
puncture otta aal venum
puncture shop la irundhu yaaravadhu anuppunga
tyre problem {v}
{v} tyre la prachanai
tyre la edho kuthiruku kaathu poiruchu
rendu tyre um puncture
{v} tyre flat
{v} got a flat
flat tyre on {v}
{v} has a puncture
{v} has a flat tyre
i have a punctured tyre
puncture repair needed for {v}
the tyre of {v} went flat
air is leaking from the tyre
tyre is losing air {v}
no air in the tyre of {v}
no air in the wheel
nail in the tyre
a nail went into the tyre of {v}
i drove over a nail
something sharp poked the tyre
tyre burst on {v}
the tyre blew out
wheel is flat on {v}
back wheel is flat
front wheel has no air
tyre is torn
the tyre is cut open
tyre split
need to change a tyre on {v}
please change my wheel
help me fix the spare wheel
need someone to fit the stepney
tyre pressure is very low {v}
tyre deflated
rubber came off the tyre
{V} பஞ்சர்
{V} பஞ்சர் ஆயிடுச்சு
{V} டயர் பஞ்சர்
டயர்ல காத்து இல்ல
{V} டயர்ல காத்து போயிடுச்சு
{V} சக்கரத்துல காத்து இல்ல
{V} வீல்ல காத்து நிக்கல
காத்து அடிக்கணும் {V.ku}
டயர்ல ஆணி ஏறிடுச்சு
டயர்ல முள்ளு குத்திடுச்சு
{V} டயர் வெடிச்சிருச்சு
டயர் வெடிச்சு போச்சு
டயர் கிழிஞ்சு போச்சு
பஞ்சர் ஒட்டணும்
{V} பின் டயர் பஞ்சர்
{V} முன் டயர் பஞ்சர்
டயர் மாத்தணும் {V.ku}
ஸ்டெப்னி மாத்தணும்
டியூப் மாத்தணும்
டயர்ல ஓட்டை
சக்கரம் காத்து இறங்கிருச்சு
பஞ்சர் ஆள் அனுப்புங்க
`),
  battery: lines(`
{v} battery down
{v} battery dead
{v} battery poiduchu
{v} battery weak ah iruku
battery la charge illa {v} start aagala
battery maathanum {v.ku}
pudhu battery venum {v.ku}
battery problem {v}
{v} start aagala
{v} start aaga maatengudhu
{v} start aagave maatudhu
{v} start panna mudiyala
start panna onnum aagala {v}
{v} self edukala
{v} self edukka maatengudhu
{v} self motor suthala
self adicha satham mattum varudhu
key potta onnum varala {v}
key thirupuna satham illa
key thirupuna onnume aagala {v}
ignition on panna onnum varala
switch potta light varala {v}
dashboard light varala
{v} la light eh eriyala
light eriyala horn adikala
horn varala light varala {v}
meter light varala {v}
{v} la current eh illa
{v} current varala
{v} la power illa
{v} dead aayiduchu
uyir illa vandi la
tik tik nu satham varudhu start aagala
tak tak nu varudhu {v} start aagala
katak katak satham varudhu start aagala
light off panna marandhuten battery pochu
light on la vittuten {v} start aagala
light ah anaikka marandhuten
raathiri full ah light erinjuruku battery down
rendu vaaram edukala {v} start aagala
romba naala nikkudhu {v} start aagala
oru maasam ota​la battery irangiruchu
jump start pannanum {v}
jump start venum
jumper cable venum {v.ku}
jumper cable irukka
battery ku charge podanum {v}
{v} kick start aagala
kaalai la irundhu start aagala {v}
{v} battery is dead
{v} has a dead battery
battery died
battery drained overnight {v}
battery is completely drained
flat battery {v}
{v} won't start
{v} is not starting
{v} doesn't start
{v} refuses to start
can't start {v}
engine will not crank
engine won't turn over {v}
only a clicking sound when i start
it clicks but won't start
{v} makes a clicking noise and does not start
nothing happens when i turn the key
no response when i turn the key {v}
no lights on the dashboard
no power in {v}
{v} is completely dead
i left the headlights on and the battery died
forgot to switch off the lights
{v} was parked for weeks and now it won't start
{v} has not been used for a month and won't start
need a jump start for {v}
can someone jump start {v}
need jumper cables
i need a new battery for {v}
battery replacement for {v}
starter is weak
self start not working {v}
{V} பேட்டரி டவுன்
{V} பேட்டரி போயிடுச்சு
{V} பேட்டரி வீக்
{V} ஸ்டார்ட் ஆகல
{V} ஸ்டார்ட் ஆக மாட்டேங்குது
{V} ஸ்டார்ட் பண்ண முடியல
{V} செல்ஃப் எடுக்கல
{V} செல்ஃப் எடுக்க மாட்டுது
செல்ஃப் அடிச்சா சத்தம் மட்டும் வருது
சாவி போட்டா ஒன்னும் வரல {V}
சாவி திருப்பினா சத்தமே இல்ல
லைட் எரியல ஹாரன் அடிக்கல
{V.la} கரண்ட் இல்ல
டாஷ்போர்டு லைட் வரல
பேட்டரி மாத்தணும் {V.ku}
புது பேட்டரி வேணும்
ஜம்ப் ஸ்டார்ட் பண்ணணும்
லைட் ஆஃப் பண்ண மறந்துட்டேன் ஸ்டார்ட் ஆகல
ரொம்ப நாளா எடுக்கல ஸ்டார்ட் ஆகல {V}
{V} உயிரே இல்ல
{v} battery check pannanum start aagala
battery pazhasu {v} start aagala
{v} start aagudhu udane off aagudhu battery
battery terminal loose {v}
{v} battery is weak
battery is old and {v} will not start
`),
  fuel: lines(`
{v.la} petrol illa
{v.la} petrol theernduchu
{v.la} petrol kaali
{v.la} petrol mudinjiruchu
petrol theerndhu {v} ninnuduchu
petrol illama {v} ninnu pochu
petrol illama maattikiten
{v.la} diesel illa
{v.la} diesel theernduchu
diesel kaali {v}
diesel mudinju pochu
{v} tank kaali
tank la onnum illa {v}
tank la oru sottu kooda illa
{v} reserve la odudhu
reserve um mudinjiruchu {v}
reserve ku vandhuruchu {v}
petrol podanum {v.ku}
petrol venum {v.ku}
rendu litre petrol venum
anju litre petrol kondu vaanga
oru litre petrol kidaikkuma
konjam petrol kudunga
petrol kondu vandhu kudunga
diesel venum {v.ku}
diesel kondu vandhu kudunga
diesel anuppunga {v.ku}
petrol anuppunga
pakkathula bunk eh illa petrol theernduchu
bunk romba dhooram petrol illa
petrol poda marandhuten {v} ninnuruchu
petrol meter zero kaatudhu
fuel meter kammi ah kaatudhu {v} ninnuduchu
meter la petrol illa nu kaatudhu
fuel theernduchu {v}
fuel illa {v.la}
fuel venum {v.ku}
eriporul illa
cng theernduchu {v}
{v} ran out of petrol
{v} ran out of diesel
{v} ran out of fuel
i ran out of petrol
we are out of fuel
out of petrol
out of gas {v}
no petrol in {v}
no fuel in {v}
no diesel in {v}
{v} has no fuel left
{v} tank is empty
the tank is empty
fuel tank is dry
fuel gauge shows empty {v}
fuel needle is at zero
running on reserve
i forgot to fill petrol
need petrol for {v}
need some diesel
bring me petrol
bring five litres of petrol
can you deliver fuel
please deliver diesel for {v}
i need fuel delivery
{v} stopped because there is no petrol
no petrol bunk nearby and {v} is empty
{V.la} பெட்ரோல் இல்ல
{V.la} பெட்ரோல் தீர்ந்துடுச்சு
{V.la} பெட்ரோல் முடிஞ்சிருச்சு
{V.la} டீசல் இல்ல
{V.la} டீசல் தீர்ந்து போச்சு
டேங்க் காலி {V}
பெட்ரோல் வேணும் {V.ku}
டீசல் வேணும் {V.ku}
பெட்ரோல் கொண்டு வாங்க
டீசல் கொண்டு வாங்க
பெட்ரோல் போட மறந்துட்டேன்
பங்க் ரொம்ப தூரம் பெட்ரோல் இல்ல
ரெண்டு லிட்டர் பெட்ரோல் வேணும்
எரிபொருள் தீர்ந்துடுச்சு
ரிசர்வ்ல ஓடுது {V}
பெட்ரோல் இல்லாம நின்னுடுச்சு {V}
`),
  towing: lines(`
{v} breakdown
{v} breakdown aayiduchu
{v} breakdown aagi road la nikkudhu
{v} pathi vazhila ninnuruchu
{v} nadu road la ninnu pochu
{v} odala ninnu pochu
{v} thideernu ninnuruchu
{v} odave maatudhu eduthutu poganum
{v} nagarala
{v} nagara maatudhu
{v} tow pannanum
towing venum {v.ku}
tow van anuppunga
tow vandi venum
recovery vandi venum {v.ku}
recovery van anuppunga
crane venum {v.ku}
crane anuppunga
{v.a} izhuthutu poganum
{v.a} thookanum
{v.a} thookitu poga vandi anuppunga
{v.a} shed ku kondu poganum
{v.a} garage ku eduthutu poganum
{v.a} workshop ku kondu poga vandi venum
{v.a} showroom ku eduthutu poganum
{v.a} veetuku kondu poganum odala
{v.a} vera oorukku anuppanum
{v.a} lorry la ethi anuppanum
{v.a} inga irundhu coimbatore ku kondu poganum
{v} accident aayiduchu
accident aagi {v} odachu pochu
{v} idichiduchu
{v.a} yaaro idichutanga
pinnadi irundhu vera vandi idichiruchu
{v} mela bus idichiruchu
{v} marathula mothiruchu
{v} suvathula mothi nikkudhu
{v} munnadi nasungi pochu
bumper odanju pochu accident
rendu vandi mothikichu
axle odanju pochu {v}
wheel kazhandu pochu {v}
{v} broke down
{v} has broken down
{v} stopped in the middle of the road
{v} stopped suddenly and will not move
{v} died on the highway
{v} is stranded
i am stranded with {v}
{v} is not moving
{v} won't move
need a tow truck
need a tow truck for {v}
please tow {v}
tow {v} to the garage
tow {v} home
take {v} to the service centre
take {v} to a mechanic
take {v} to the showroom
send a flatbed for {v}
need a flatbed truck
need a crane for {v}
need a recovery vehicle
pick up {v} and drop it at the workshop
move {v} to another city
shift {v} to my house
transport {v}
i had an accident
{v} met with an accident
{v} crashed
someone hit {v}
a bus hit {v}
{v} was hit by another vehicle
{v} hit a tree
{v} hit a wall
{v} is badly damaged after a crash
front of {v} is smashed
the axle broke {v}
the wheel came off {v}
{V} பிரேக்டவுன்
{V} பிரேக்டவுன் ஆயிடுச்சு
{V} நடு ரோட்ல நின்னுடுச்சு
{V} வழியில நின்னு போச்சு
{V} நகர மாட்டேங்குது
{V} ஓடல
டோ பண்ணணும் {V}
டோயிங் வேணும் {V.ku}
கிரேன் வேணும் {V.ku}
{V.a} தூக்கணும்
{V.a} இழுத்துட்டு போகணும்
{V.a} ஷெட்டுக்கு கொண்டு போகணும்
{V.a} கேரேஜுக்கு எடுத்துட்டு போகணும்
{V.a} வீட்டுக்கு கொண்டு போகணும்
{V} விபத்து ஆயிடுச்சு
{V} ஆக்சிடென்ட் ஆயிடுச்சு
{V} இடிச்சிடுச்சு
வேற வண்டி இடிச்சிடுச்சு
{V} மரத்துல மோதிடுச்சு
ரிக்கவரி வண்டி அனுப்புங்க
{v.a} safe ah oru edathuku kondu poganum
{v} odala shed varaikum izhuthutu ponga
{v} work aagala home ku eduthutu poganum
bring {v} to the workshop
{v} can't be driven take it to the garage
get {v} off the road
`),
  lockout: lines(`
{v} key ulla maatikichu
{v} saavi ulla iruku door lock
saavi ulla vechu poottiten {v}
key ulla vittuten {v}
key ah ulla vechu door saathiten
saavi vandi kulla iruku door thirakkala
{v} door thirakkala
{v} door open aagala saavi ulla
{v} kadhavu thirakka mudiyala
{v} lock aayiduchu key ulla
key dashboard mela iruku door lock aayiduchu
saavi seat kulla vizhundhuruchu lock aayiduchu
{v} saavi kaanom
{v} key kaanala
{v} key miss aayiduchu
{v} saavi tholachuten
saavi enga pochu nu theriyala {v}
saavi keela vizhundhuruchu kidaikala
key thedi paathen kidaikala {v}
{v} saavi odanjuruchu
key odanju lock la maatikichu
key lock kulla sikkikichu {v}
paadhi key ulla maatikichu
key suthala {v}
{v} remote work aagala
remote button amukuna thirakala
remote battery pochu door thirakala
smart key work aagala {v}
central lock maatikichu
sit under seat box kulla key iruku scooty
seat adila saavi pottu mooditen {v}
duplicate key venum {v.ku}
key pannanum {v.ku}
pootu thirakkanum {v}
lock odaikanum {v}
{v} handle lock thirakala
locked out of {v}
i am locked out
i locked {v} with the key inside
keys are inside {v}
left my keys in {v}
left the key inside and closed the door
key is inside the boot
key is under the seat and it is locked
my keys are locked in {v}
{v} door is locked and the key is inside
cannot open {v}
can't open the door of {v}
unable to unlock {v}
{v} will not unlock
lost the key of {v}
i lost my key
i can't find my keys
key is missing {v}
i dropped my key and can't find it
key broke in the lock
my key snapped in {v}
the key is stuck in the ignition
key is bent
key fob is not working
remote is not unlocking {v}
need a duplicate key for {v}
need a locksmith
someone to open {v}
{V} சாவி உள்ள மாட்டிக்கிச்சு
{V} சாவி உள்ள இருக்கு டோர் லாக்
சாவிய உள்ள விட்டுட்டேன் {V}
{V} சாவி காணோம்
{V} சாவி தொலைச்சிட்டேன்
சாவி கிடைக்கல {V}
{V} சாவி உடைஞ்சு போச்சு
சாவி லாக்ல மாட்டிக்கிச்சு
{V} கதவு திறக்கல
{V} டோர் திறக்க முடியல
{V} பூட்டிக்கிச்சு சாவி உள்ள
ரிமோட் வேலை செய்யல {V}
டூப்ளிகேட் சாவி வேணும்
சாவி சீட்டுக்கு அடில இருக்கு
key lock la sikkikichu suthala {v}
lock kulla key maatikichu {v}
saavi lock la suthala
saavi vechu lock panniten {v}
saavi pocket la illa enga vizhundhuchu theriyala {v}
{v} saavi yaaro eduthutu poitanga
key drain la vizhundhuruchu
i have no key for {v}
somebody took the key of {v}
{v} got locked by itself with the key inside
{v} is locked and i can't get in
i can't get inside {v}
`),
  mechanical: lines(`
{v} engine la satham varudhu
{v} engine la vidhyasamaana satham
{v} engine odumbodhu thatudhu
{v} engine romba soodu aagudhu
{v} romba heat aagudhu
{v} overheat aayiduchu
heat meter mela yeriruchu {v}
radiator la thanni ozhugudhu
radiator la thanni illa {v}
coolant leak {v}
bonnet la pugai varudhu
{v} la irundhu pugai varudhu
silencer la karuppu pugai varudhu
{v} la oil ozhugudhu
{v} keela oil sottudhu
engine oil kammi {v}
{v} brake pidikala
{v} brake pidikka maatudhu
brake adicha nikkala {v}
brake la satham varudhu
brake fail aayiduchu {v}
brake pedal keela poiduchu
{v} clutch pidikala
{v} clutch wire arundhuruchu
clutch loose aayiduchu {v}
clutch plate pochu
{v} gear vizhala
{v} gear maathala
gear maatikichu {v}
{v} gear box problem
{v} chain arundhuruchu
{v} chain kazhandhuruchu
chain loose ah iruku
{v} accelerator edukala
{v} pickup illa
{v} izhukala
{v} speed pogala
{v} medhuva dhaan pogudhu pickup varala
{v} off aagi off aagi pogudhu
{v} missing adikudhu
{v} jerk adikudhu
steering kashtama iruku {v}
steering suthala {v}
{v} steering vibrate aagudhu
{v} aadudhu ota mudiyala
shock absorber pochu {v}
suspension la satham
fan belt arundhuruchu
{v} la engine light eriyudhu
warning light varudhu {v}
{v} ac work aagala
wiper work aagala
headlight eriyala {v}
{v.ku} mechanic venum
mechanic anuppunga {v.ku}
mechanic vara mudiyuma
{v} repair pannanum
{v} la edho problem mechanic paakanum
{v} edho prachanai enna nu theriyala
{v} spark plug problem
self ok aana engine off aagudhu
{v} is overheating
engine is too hot {v}
steam is coming from the bonnet
smoke is coming from {v}
black smoke from the exhaust
strange noise from the engine
{v} makes a rattling noise
knocking sound in the engine
{v} is leaking oil
oil leak under {v}
water is leaking from the radiator
coolant is leaking
brakes are not working {v}
{v} brake failed
brake pedal goes to the floor
squeaking sound when i brake
clutch is not working {v}
clutch cable snapped
gear is stuck {v}
{v} is not shifting gears
can't change gear
chain came off {v}
chain is broken
{v} has no pickup
{v} is losing power
{v} jerks while driving
{v} keeps switching off
{v} vibrates a lot
steering is hard {v}
steering is not turning
engine warning light is on {v}
a red light is showing on the dashboard
ac is not cooling
need a mechanic for {v}
send a mechanic
something is wrong with {v}
{v} needs repair
engine problem {v}
{V} இன்ஜின்ல சத்தம் வருது
{V} ரொம்ப சூடு ஆகுது
{V} ஓவர்ஹீட் ஆயிடுச்சு
பானட்ல இருந்து ஆவி வருது
{V} பின்னாடி கருப்பு புகை வருது
ஆயில் ஒழுகுது {V}
ரேடியேட்டர்ல தண்ணி ஒழுகுது
{V} பிரேக் பிடிக்க மாட்டேங்குது
பிரேக் ஃபெயில் ஆயிடுச்சு
{V} கிளட்ச் வேலை செய்யல
{V} கியர் மாறல
{V} கியர் மாட்டிக்கிச்சு
{V} செயின் அறுந்துடுச்சு
{V} பிக்கப் இல்ல
ஸ்டீயரிங் டைட்டா இருக்கு {V}
இன்ஜின் லைட் எரியுது
{V.ku} மெக்கானிக் வேணும்
மெக்கானிக் அனுப்புங்க
{V.la} ஏதோ பிரச்சனை
{V} ரிப்பேர் பண்ணணும்
{v} odumbodhu nadungudhu
{v} engine la edho odanja maadhiri satham
{v} heat aagi ninnuduchu
brake romba weak {v}
horn work aagala {v}
{v} meter work aagala
indicator work aagala
{v} is making a weird noise
burning clutch smell from {v}
please ask the mechanic to look at {v}
`),
  winching: lines(`
{v} kuzhila maatikichu
{v} kuzhi la vizhundhuruchu
{v} kuzhi la irangiruchu
{v} pallathula vizhundhuruchu
{v} pallathula maatikichu
{v} oru pakkam pallathula irangiruchu
{v} road ah vittu keela irangiruchu
{v} saalai orathula irangi maatikichu
{v} sethula maatikichu
{v} sethula sikkikichu
{v} sethula pudhanjiruchu
{v} chagadhi la maatikichu
sagadhi la wheel suthudhu {v} varala
{v} manal la maatikichu
{v} manal la sikkikichu
{v} manal la wheel pudhanjuruchu
eera mannula {v} maatikichu
{v} wheel suthudhu aana nagarala sethu
{v} thanni la maatikichu
{v} mazhai thanni la maatikichu
{v} vellathula maatikichu
{v} vaikaal la irangiruchu
{v} vaaikaal la vizhundhuruchu
{v} drain la irangiruchu
{v} saakadai la vizhundhuruchu
{v} odai la irangiruchu
{v} kulathula irangiruchu
{v} vayal la irangiruchu
{v} thottathula maatikichu
{v} kinathu pakkam irangiruchu
{v.a} veliya izhukanum
{v.a} veliya edukanum kuzhila iruku
{v.a} kuzhi la irundhu thookanum
{v.a} mela edukanum
kayiru katti izhukanum {v}
{v} kavizhnduruchu
{v} saanju kidakudhu pallathula
{v} is stuck in mud
{v} is stuck in a pit
{v} is stuck in a ditch
{v} is stuck in sand
{v} is stuck in water
{v} fell into a ditch
{v} fell into a pit
{v} went off the road
{v} slid into the drain
{v} rolled into a field
{v} is in the canal
one wheel is in the drain
wheels are spinning and {v} is not coming out
wheel is stuck in a hole
tyres are sinking in the sand
{v} sank in the mud
{v} is stuck on a slope
{v} slipped down the slope
pull {v} out of the mud
pull {v} out
need a winch for {v}
need someone to pull {v} out of the ditch
{v} got stuck in flood water
{v} skidded off the road
{v} tipped over into the ditch
{V} குழியில மாட்டிக்கிச்சு
{V} குழியில விழுந்துடுச்சு
{V} பள்ளத்துல இறங்கிடுச்சு
{V} பள்ளத்துல மாட்டிக்கிச்சு
{V} சேத்துல மாட்டிக்கிச்சு
{V} சேறுல சிக்கிக்கிச்சு
{V} மணல்ல மாட்டிக்கிச்சு
{V} மணல்ல புதைஞ்சிடுச்சு
{V} தண்ணில மாட்டிக்கிச்சு
{V} வாய்க்கால்ல விழுந்துடுச்சு
{V} சாக்கடைல இறங்கிடுச்சு
{V} வயல்ல இறங்கிடுச்சு
{V.a} வெளிய இழுக்கணும்
{V.a} குழியில இருந்து எடுக்கணும்
{V} ரோட்ட விட்டு இறங்கிடுச்சு
`),
  "ev-charging": lines(`
{e} charge illa
{e} charge theernduchu
{e} charge mudinjiruchu
{e} charge kaali
{e} la charge kammi ah iruku
{e} charge zero
{e} battery charge theernduchu
{e} battery kaali
{e} battery full ah irangiruchu
{e} battery mudinju pochu
{e} battery drain aayiruchu
{e} battery zero percent
{e.ku} charge podanum
{e.ku} charging venum
{e.ku} charger venum
{e} charge aagama ninnuduchu
charging station dhooram {e} ninnuduchu
charging station eh illa {e}
charging point theduren {e}
{e} oru percent dhaan iruku
{e} range illa
{e} range mudinjiruchu
{e} range kammi ah kaatudhu
{e} anju percent la ninnuduchu
{e} charge pannanum road la nikkuren
charge theernduchu
charge illa nadu road la nikkuren
mobile charger van anuppunga
{e} is out of charge
{e} has no charge
{e} ran out of charge
{e} ran out of battery
{e} battery is empty
{e} battery is at one percent
{e} has only 3 percent left
{e} has 5 percent battery
{e} needs charging
{e} needs to be charged
need a mobile charger for {e}
need emergency charging
charge my {e}
no range left on {e}
range is zero on {e}
{e} stopped because the charge is over
no charging station nearby {e}
{E} சார்ஜ் இல்ல
{E} சார்ஜ் தீர்ந்து போச்சு
{E} சார்ஜ் முடிஞ்சிருச்சு
{E.ku} சார்ஜ் போடணும்
{E} பேட்டரி சார்ஜ் காலி
{E} சார்ஜ் ஜீரோ
சார்ஜர் வேணும் {E.ku}
சார்ஜிங் ஸ்டேஷன் இல்ல {E}
`),
  sos: lines(`
accident aagi adi patturuku
yaarukko adi patturuku
enaku adi patturuku
en nanbanuku adi patturuku
appa ku adi patturuku
kaal odanjuruchu accident
kai la adi raththam varudhu
raththam varudhu udane vaanga
raththam niraya pogudhu
thala la adi patturuku
mayakkam pottu vizhundhutaru
moochu vida mudiyala
nenju vali varudhu
nenju valikudhu
ambulance venum udane
ambulance koopidunga
{v} thee pudichuruchu
{v} eriyudhu
{v} neruppu pudichuruchu
{v} kulla aal maatikitanga
{v} kavizhndhu ulla aalunga irukanga
uyiruku aabathu
kaapathunga
kaapathunga yaaravadhu vaanga
emergency
romba avasaram adi patturuku
bike la irundhu vizhundhutaanga adi
{v} la irundhu keela vizhundhu adi
somebody is hurt
someone is injured
my friend is hurt badly
my father is bleeding
he is bleeding from the head
she is unconscious
he is not breathing
he fainted
chest pain
i am having chest pain
my leg is broken
broken arm after the accident
people are trapped inside {v}
someone is stuck inside {v} after the crash
{v} is on fire
{v} caught fire
there are flames from {v}
need an ambulance
call an ambulance
please save us
help it is an emergency
life in danger
we fell from the bike and are injured
a person is lying on the road injured
அடி பட்டிருக்கு ரத்தம் வருது
யாருக்கோ அடி பட்டிருக்கு
மயங்கி விழுந்துட்டாங்க
மூச்சு விட முடியல
நெஞ்சு வலிக்குது
ஆம்புலன்ஸ் வேணும்
ஆம்புலன்ஸ் கூப்பிடுங்க
{V} தீ பிடிச்சிடுச்சு
{V} எரியுது
காப்பாத்துங்க
உயிருக்கு ஆபத்து
எமர்ஜென்சி
கால் உடைஞ்சிடுச்சு
{V} உள்ள ஆள் மாட்டிக்கிட்டாங்க
`),
};

/** Nothing to send help for (yet): greetings, prices, other business. Thozhan must ask, not guess. */
export const NOTHING = lines(`
hello
hello sir
hello anna
hi
vanakkam
good morning
yaaru pesuradhu
yaar neenga
hello ketkudha
naan pesuradhu ketkudha
can you hear me
who is this
what is this app
how does this work
idhu eppadi work aagudhu
ennala mudiyala
help
help venum
help pannunga
udhavi venum
i need help
i need some help please
please send someone
yaaravadhu anuppunga
seekiram vaanga
udane vaanga
konjam help pannunga anna
oru prachanai
oru problem
enna panradhu nu theriyala
i don't know what to do
evlo aagum
evlo kaasu
charge evlo aagum unga service ku
rate enna
how much does it cost
what is the price
how much will you charge me
eppo varuveenga
evlo neram aagum varadhuku
when will you come
how long will it take
how far are you
enga irukeenga
where is your office
which areas do you cover
unga office enga
unga phone number enna
can i talk to a person
manager kitta pesanum
customer care number
complaint pannanum
i have a complaint
last time service nalla illa
the technician was late
technician innum varala
technician ennachu
booking cancel pannanum
cancel my request
cancel pannidunga
refund venum
i want my money back
payment aagala
payment fail aayiduchu
upi work aagudha
cash kudukkalama
do you accept cards
bill anuppunga
invoice venum
nandri
romba nandri
thank you
thanks a lot
ok bye
sari
ok
aama
illa
yes
no
wait
oru nimisham
konjam wait pannunga
apram pesuren
i will call later
naan veetla iruken
naan office la iruken
naan highway la iruken
naan bus stand kitta iruken
i am near the railway station
i am at home
naan chennai la iruken
naan kovai pakkam
mazhai varudhu
iruttaa iruku
it is raining here
enna naal iniku
time enna
today is sunday
saptiya
nalla iruken
eppadi irukeenga
how are you
{v} nalla odudhu
{v} is fine
{v} okay dhaan
{v} vaanganum
{v} vikkanum
i want to buy {v}
i want to sell {v}
{v} service pannanum next week
{v} service due iruku
regular service for {v}
{v} water wash pannanum
{v} wash venum
{v.ku} insurance podanum
insurance for {v}
insurance claim epdi
{v} rc book venum
{v} loan
{v.ku} fine katanum
{v} rent ku venum
rent {v}
{v} park panna edam venum
{v} colour maathanum
{v} mileage kammi
{v} pudhusu
new {v} price
petrol vilai evlo
diesel rate enna iniku
petrol bunk enga iruku
where is the nearest petrol pump
petrol potuten
i filled petrol already
naan petrol bunk la velai paakuren
tyre kadai enga iruku
tyre price enna
where can i buy tyres
puncture kadai vechiruken
battery kadai enga
mobile battery low
phone la charge illa
my phone battery is low
phone charge theernduchu
phone key pad work aagala
veetu saavi kaanom
house key is missing
veetla current illa
no power at home
key board vaanganum
driver job iruka
do you have a job
naan mechanic
i am a mechanic
naan technician ah sera virumburen
how do i join as a technician
partner ah join pannanum
school bus late
bus eppo varum
train eppo
auto venum
taxi venum
cab book pannanum
i need a cab
pickup and drop venum
food order pannanum
hotel enga iruku
hospital enga iruku
traffic adhigama iruku
road block
police vandhaanga
toll evlo
tamil la pesunga
english la pesunga
speak in tamil
do you speak hindi
தமிழ்ல பேசுங்க
வணக்கம்
நன்றி அண்ணா
ஹலோ
ஹலோ கேக்குதா
எவ்ளோ ஆகும்
எவ்ளோ நேரம் ஆகும்
எப்போ வருவீங்க
எங்க இருக்கீங்க
உதவி வேணும்
யாராவது அனுப்புங்க
சீக்கிரம் வாங்க
ஒரு நிமிஷம்
நான் வீட்ல இருக்கேன்
நான் ஹைவேல இருக்கேன்
மழை வருது
கேன்சல் பண்ணுங்க
பணம் எவ்ளோ
{V} நல்லா ஓடுது
{V} வாங்கணும்
{V} விக்கணும்
{V} சர்வீஸ் பண்ணணும் அடுத்த வாரம்
{V.ku} இன்சூரன்ஸ் போடணும்
{V} கழுவணும்
{v}
{v} iruku
ennoda vandi {v}
{V}
naan mechanic illa
naan oru mechanic paakanum nu nenaikiren velaiku
mechanic velai iruka
i work as a mechanic
i work in a garage
how long will you take
how long should i wait
how long is the warranty
how long is the queue
how much time
how many minutes
how do i pay
how can i contact you
how do i use this
how are your ratings
will you come at night
do you work on sunday
are you open now
is this available in erode
is it safe
is anyone there
are you a robot
are you human
what is your name
what can you do
what is resqnow
who made you
tell me a joke
sing a song
play music
{v} pudhusa vaanginen
{v} pudhu vandi
i bought {v} yesterday
{v} is new
{v} is very good
{v} romba pidikum
{v} photo anuppren
{v} number sollanum ah
{v} number plate
{v} papers
{v} licence
{v} washing evlo
{v} oil change next month
{v} modification pannanum
which is the best {v}
en paiyan {v} otran
naan {v} oturen
naan {v} la poren
i am driving {v}
i am going in {v}
{v} la poitu iruken
{v} vandhuruchu
{v} okay aayiduchu
{v} sari aayiduchu
problem solve aayiduchu
it is fixed now
no problem
onnum problem illa
edhuvum venaam
i don't need anything
nothing just checking
summa test panren
just testing
testing testing one two three
thappa open panniten
opened by mistake
wrong ah amukiten
venaam vidunga
apram paakalam
naalaiku vaanga
come tomorrow
next week
amma kitta kekuren
wife ku call panren
friend varaan
en friend varuvaan
naan kaathutu iruken
i am waiting here
naan bus la poren
bus la iruken
train la iruken
petrol bunk la iruken
i am at the petrol bunk
i am standing near a petrol pump
naan tyre kadai kitta iruken
near the tyre shop
naan battery kadai pakkathula iruken
naan mechanic shed kitta iruken
i am near the mechanic shop
car park la iruken
i am in the car park
i am waiting in the car
kuzhandhai azhudhu
the baby is crying
saapidanum
thanni venum kudika
drinking water venum
i am hungry
tired ah iruku
i am tired
thookam varudhu
veyil adhigam
it is very hot today
veyil romba soodu
romba soodu iniku
kaathu adikudhu
romba kaathu
the wind is strong
light podunga
velicham illa inga
no street lights here
road mosama iruku
the road is bad
road work nadakudhu
nalla road
satham adhigama iruku traffic
it is noisy here
phone key kaanom
en phone kaanom
i lost my phone
i lost my wallet
purse tholanjuruchu
bag ulla vittuten
i left my bag in the hotel
room key ulla iruku
office key lost
laptop start aagala
my laptop won't start
phone start aagala
tv work aagala
fridge work aagala
mobile charger venum
phone charger iruka
charge pannanum phone
washing machine leak aagudhu
veetla thanni leak
gas cylinder venum
cooking gas theernduchu
movie ticket
cricket score enna
நான் பஸ்ல இருக்கேன்
நான் பெட்ரோல் பங்க்ல இருக்கேன்
ஃபோன்ல சார்ஜ் இல்ல
வீட்டு சாவி காணோம்
ரொம்ப வெயில்
சும்மா டெஸ்ட் பண்றேன்
ஒன்னும் பிரச்சனை இல்ல
நீங்க யாரு
உங்க பேர் என்ன
நாளைக்கு வாங்க
தப்பா ஓப்பன் பண்ணிட்டேன்
`);
