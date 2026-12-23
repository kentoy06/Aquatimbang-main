// AquaTimbang - language switcher for the Fish Vendor dashboard.
// English text is the key; Filipino and Cebuano translations are below.
// Text without a translation is shown in English.

import { createContext, useContext, useState } from "react";
import { STAFF_PHRASES } from "./staff.js";
import { LANDING_PHRASES } from "./landing.js";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "fil", label: "Filipino" },
  { code: "ceb", label: "Cebuano (Bisaya)" },
];

const STORAGE_KEY = "vendorLanguage";

// [Filipino, Cebuano]
const PHRASES = {
  // Sidebar and header
  "PRICES": ["PRESYO", "PRESYO"],
  "SUGGESTIONS": ["MUNGKAHI", "SUGYOT"],
  "TOOLS": ["KASANGKAPAN", "GAMIT"],
  "ACCOUNT": ["ACCOUNT", "ACCOUNT"],
  "FISH VENDOR": ["TINDERO NG ISDA", "TINDERO SA ISDA"],
  "Fish Vendor": ["Tindero ng Isda", "Tindero sa Isda"],
  "Dashboard": ["Dashboard", "Dashboard"],
  "Current Fish Prices": ["Kasalukuyang Presyo ng Isda", "Presyo sa Isda Karon"],
  "Price Trends": ["Takbo ng Presyo", "Dagan sa Presyo"],
  "Price Forecast": ["Pagtataya ng Presyo", "Tagna sa Presyo"],
  "Submit Suggested Price": ["Magmungkahi ng Presyo", "Mosugyot og Presyo"],
  "My Suggested Prices": ["Aking mga Mungkahing Presyo", "Akong mga Gisugyot nga Presyo"],
  "Community Average": ["Karaniwang Presyo ng Komunidad", "Kasagaran nga Presyo sa Komunidad"],
  "Fair Price Calculator": ["Calculator ng Patas na Presyo", "Calculator sa Patas nga Presyo"],
  "Export Reports": ["I-export ang Ulat", "I-export ang Report"],
  "Notifications": ["Mga Abiso", "Mga Pahibalo"],
  "My Profile": ["Aking Profile", "Akong Profile"],
  "Help / How to Use": ["Tulong / Paano Gamitin", "Tabang / Unsaon Paggamit"],
  "↪ Logout": ["↪ Mag-logout", "↪ Mo-logout"],
  "Language": ["Wika", "Pinulongan"],
  "View official fish prices and compute fair selling amounts": [
    "Tingnan ang opisyal na presyo ng isda at kuwentahin ang patas na halaga ng benta",
    "Tan-awa ang opisyal nga presyo sa isda ug kuwentaha ang patas nga kantidad sa baligya",
  ],

  // Dashboard
  "Welcome, {name}!": ["Maligayang pagdating, {name}!", "Maayong pag-abot, {name}!"],
  "Official LGU prices for {place}.": ["Opisyal na presyo ng LGU para sa {place}.", "Opisyal nga presyo sa LGU para sa {place}."],
  "all municipalities": ["lahat ng munisipyo", "tanang munisipyo"],
  "My Fish Today": ["Aking mga Isda Ngayon", "Akong mga Isda Karon"],
  "Latest official prices of the fish you sell. Tap a fish to see its photo.": [
    "Pinakabagong opisyal na presyo ng mga isdang tinda mo. Pindutin ang isda para makita ang larawan nito.",
    "Pinakabag-ong opisyal nga presyo sa mga isda nga imong gibaligya. Pindota ang isda aron makita ang hulagway niini.",
  ],
  "No published price yet": ["Wala pang opisyal na presyo", "Wala pay opisyal nga presyo"],
  "You have not chosen the fish you sell. Add them in My Profile.": [
    "Hindi mo pa napipili ang mga isdang tinda mo. Idagdag ito sa Aking Profile.",
    "Wala pa nimo mapili ang mga isda nga imong gibaligya. Idugang kini sa Akong Profile.",
  ],
  "Choose My Fish": ["Piliin ang Aking Isda", "Pilia ang Akong Isda"],
  "Published Species": ["Mga Isdang may Presyo", "Mga Isda nga may Presyo"],
  "Average Published Price / KG": ["Karaniwang Presyo / KG", "Kasagaran nga Presyo / KG"],
  "My Pending Suggestions": ["Aking Nakabinbing Mungkahi", "Akong mga Sugyot nga Naghulat"],
  "Latest Official Fish Prices": ["Pinakabagong Opisyal na Presyo ng Isda", "Pinakabag-ong Opisyal nga Presyo sa Isda"],
  "Only LGU-published records": ["Mga presyong inilathala lamang ng LGU", "Mga presyo nga gipatik lang sa LGU"],
  "View All Prices": ["Tingnan Lahat ng Presyo", "Tan-awa Tanang Presyo"],
  "SPECIES": ["ISDA", "ISDA"],
  "PRICE / KG": ["PRESYO / KG", "PRESYO / KG"],
  "AS OF": ["PETSA", "PETSA"],
  "Your fish": ["Tinda mo", "Imong baligya"],

  // Current prices and municipality picker
  "Latest official LGU prices. Tap a fish to see its photo.": [
    "Pinakabagong opisyal na presyo ng LGU. Pindutin ang isda para makita ang larawan nito.",
    "Pinakabag-ong opisyal nga presyo sa LGU. Pindota ang isda aron makita ang hulagway niini.",
  ],
  "FISH SPECIES": ["URI NG ISDA", "MATANG SA ISDA"],
  "MUNICIPALITY": ["MUNISIPYO", "MUNISIPYO"],
  "OFFICIAL PRICE / KG": ["OPISYAL NA PRESYO / KG", "OPISYAL NGA PRESYO / KG"],
  "RECORDED DATE": ["PETSA NG TALA", "PETSA SA REKORD"],
  "STATUS": ["ESTADO", "KAHIMTANG"],
  "Published": ["Nailathala", "Gipatik"],
  "Municipality:": ["Munisipyo:", "Munisipyo:"],
  "All municipalities": ["Lahat ng munisipyo", "Tanang munisipyo"],
  "Municipalities remain selectable even when they have no published prices.": [
    "Mapipili pa rin ang munisipyo kahit wala pang presyo.",
    "Mapili gihapon ang munisipyo bisan wala pay presyo.",
  ],
  "Loading published prices…": ["Kinukuha ang mga presyo…", "Gikuha ang mga presyo…"],
  "Could not load official prices: {error}": ["Hindi makuha ang opisyal na presyo: {error}", "Dili makuha ang opisyal nga presyo: {error}"],
  "No published LGU prices are available yet.": ["Wala pang opisyal na presyo ng LGU.", "Wala pay opisyal nga presyo sa LGU."],

  // Fish details window
  "Fish Details": ["Detalye ng Isda", "Detalye sa Isda"],
  "Scientific name": ["Siyentipikong pangalan", "Siyentipikong ngalan"],
  "Latest suggested price": ["Pinakabagong mungkahing presyo", "Pinakabag-ong gisugyot nga presyo"],
  "No description yet.": ["Wala pang paglalarawan.", "Wala pay paghulagway."],
  "No photo of this fish yet.": ["Wala pang larawan ang isdang ito.", "Wala pay hulagway kini nga isda."],
  "Close": ["Isara", "Sirado"],
  "No photo yet": ["Wala pang larawan", "Wala pay hulagway"],
  "No fish species registered": ["Wala pang nakarehistrong isda", "Wala pay narehistro nga isda"],
  "Compute Price": ["Kuwentahin ang Presyo", "Kuwentaha ang Presyo"],

  // Fair price calculator
  "Calculate a reference amount using the latest published LGU fish price.": [
    "Kuwentahin ang halaga gamit ang pinakabagong opisyal na presyo ng LGU.",
    "Kuwentaha ang kantidad gamit ang pinakabag-ong opisyal nga presyo sa LGU.",
  ],
  "Reference calculation only": ["Para sa sanggunian lamang", "Para pakisayran lang"],
  "The amount is based on the latest published LGU price for the selected municipality. Actual transactions may differ.": [
    "Ang halaga ay batay sa pinakabagong opisyal na presyo ng LGU sa napiling munisipyo. Maaaring iba ang aktuwal na bentahan.",
    "Ang kantidad gibase sa pinakabag-ong opisyal nga presyo sa LGU sa napili nga munisipyo. Mahimong lahi ang tinuod nga baligyaay.",
  ],
  "Select a specific municipality to calculate a price.": [
    "Pumili ng isang munisipyo para makakuwenta ng presyo.",
    "Pagpili og usa ka munisipyo aron makakuwenta og presyo.",
  ],
  "Compute Reference Amount": ["Kuwentahin ang Halaga", "Kuwentaha ang Kantidad"],
  "Weight × latest published price per kilogram": ["Timbang × pinakabagong presyo kada kilo", "Timbang × pinakabag-ong presyo matag kilo"],
  "Fish Species": ["Uri ng Isda", "Matang sa Isda"],
  "Weight in Kilograms": ["Timbang sa Kilo", "Timbang sa Kilo"],
  "Please enter a weight greater than zero.": ["Maglagay ng timbang na higit sa zero.", "Pagbutang og timbang nga labaw sa zero."],
  "Latest Published LGU Price per KG": ["Pinakabagong Presyo ng LGU kada KG", "Pinakabag-ong Presyo sa LGU matag KG"],
  "Not available": ["Wala pa", "Wala pa"],
  "No published price for {fish} in {place}. Try another species or municipality.": [
    "Walang opisyal na presyo ang {fish} sa {place}. Subukan ang ibang isda o munisipyo.",
    "Walay opisyal nga presyo ang {fish} sa {place}. Sulayi ang laing isda o munisipyo.",
  ],
  "Computation Result": ["Resulta", "Resulta"],
  "Reference amount for the selected weight": ["Halaga para sa napiling timbang", "Kantidad para sa napili nga timbang"],
  "REFERENCE AMOUNT": ["HALAGA", "KANTIDAD"],
  "Select a published price and enter a valid weight": ["Pumili ng isda at maglagay ng tamang timbang", "Pagpili og isda ug pagbutang og saktong timbang"],
  "Clear": ["Burahin", "Papasa"],
  // Fish scanner (phase 1)
  "Scan fish": ["I-scan ang isda", "I-scan ang isda"],
  "Scan Fish": ["I-scan ang Isda", "I-scan ang Isda"],
  "Take a photo of your fish to help build the AquaTimbang fish scanner.": [
    "Kunan ng litrato ang iyong isda para makatulong sa paggawa ng AquaTimbang fish scanner.",
    "Kuhai og litrato ang imong isda aron makatabang sa paghimo sa AquaTimbang fish scanner.",
  ],
  "Take a clear photo of the fish only, with no people in it. Then choose which fish it is. Your photos help build a scanner that will recognize fish automatically.": [
    "Kumuha ng malinaw na litrato ng isda lamang, walang tao. Piliin kung anong isda ito. Makatutulong ang iyong mga litrato sa paggawa ng scanner na kusang makakakilala ng isda.",
    "Pagkuha og klaro nga litrato sa isda lang, walay tawo. Pilia kung unsang isdaa kini. Makatabang ang imong mga litrato sa paghimo og scanner nga makaila sa isda.",
  ],
  "Lay the fish flat, fill the photo with it, and use good light.": [
    "Ilatag nang patag ang isda, punuin ang litrato nito, at gumamit ng magandang ilaw.",
    "Ipahigda ang isda, pun-a ang litrato niini, ug gamita ang maayong suga.",
  ],
  "Take Photo": ["Kumuha ng Litrato", "Pagkuha og Litrato"],
  "Retake Photo": ["Kunan Muli", "Kuhai Pag-usab"],
  "Choose from Album": ["Pumili sa Album", "Pagpili sa Album"],
  "Your fish photo": ["Litrato ng iyong isda", "Litrato sa imong isda"],
  "Which fish is this?": ["Anong isda ito?", "Unsang isdaa kini?"],
  "Save Photo": ["I-save ang Litrato", "I-save ang Litrato"],
  "Photo saved. Thank you!": ["Na-save ang litrato. Salamat!", "Na-save ang litrato. Salamat!"],
  "Your {fish} photo will be checked by the LGU and used to teach the AquaTimbang fish scanner.": [
    "Susuriin ng LGU ang iyong litrato ng {fish} at gagamitin para turuan ang AquaTimbang fish scanner.",
    "Susihon sa LGU ang imong litrato sa {fish} ug gamiton aron tudloan ang AquaTimbang fish scanner.",
  ],
  "{fish}: {count} of {target} photos": ["{fish}: {count} sa {target} litrato", "{fish}: {count} sa {target} ka litrato"],
  "Fish photos you have shared: {n}": [
    "Mga litrato ng isda na naibahagi mo: {n}",
    "Mga litrato sa isda nga imong naambit: {n}",
  ],
  "Scan another fish": ["Mag-scan ng iba pang isda", "Pag-scan og laing isda"],
  "Done": ["Tapos na", "Human na"],
  // Profit Helper
  "Profit Helper": ["Tulong sa Kita", "Tabang sa Ganansya"],
  "Enter what you paid at the fish port to see your profit and a fair selling price.": [
    "Ilagay ang ibinayad mo sa bagsakan para makita ang iyong kita at patas na presyo ng benta.",
    "Ibutang ang imong gibayad sa bagsakan aron makita ang imong ganansya ug patas nga presyo sa baligya.",
  ],
  "Kilos bought": ["Kilong binili", "Kilo nga gipalit"],
  "Buying price per kg": ["Presyo ng bili kada kg", "Presyo sa pagpalit matag kg"],
  "Other costs": ["Ibang gastos", "Ubang gasto"],
  "ice, transport, stall fee": ["yelo, pamasahe, bayad sa puwesto", "yelo, plete, bayad sa puwesto"],
  "Expected unsold or spoiled": ["Inaasahang hindi mabebenta o masisira", "Gidahom nga dili mabaligya o madunot"],
  "Your selling price per kg": ["Iyong presyo ng benta kada kg", "Imong presyo sa baligya matag kg"],
  "Leave blank to use the LGU price ({price}).": [
    "Iwanang blangko para gamitin ang presyo ng LGU ({price}).",
    "Biyai nga blangko aron gamiton ang presyo sa LGU ({price}).",
  ],
  "No LGU price for this fish yet, so enter your own selling price.": [
    "Wala pang presyo ng LGU para sa isdang ito, kaya ilagay ang sarili mong presyo.",
    "Wala pay presyo sa LGU para niining isdaa, busa ibutang ang imong kaugalingong presyo.",
  ],
  "Kilos bought must be more than zero.": ["Dapat higit sa zero ang kilong binili.", "Kinahanglan labaw sa zero ang kilo nga gipalit."],
  "Buying price must be more than zero.": ["Dapat higit sa zero ang presyo ng bili.", "Kinahanglan labaw sa zero ang presyo sa pagpalit."],
  "Other costs can't be negative.": ["Hindi puwedeng negatibo ang ibang gastos.", "Dili pwede negatibo ang ubang gasto."],
  "Unsold or spoiled must be from 0 to 99%.": ["Dapat 0 hanggang 99% ang hindi mabebenta.", "Kinahanglan 0 hangtod 99% ang dili mabaligya."],
  "Selling price must be more than zero.": ["Dapat higit sa zero ang presyo ng benta.", "Kinahanglan labaw sa zero ang presyo sa baligya."],
  "Fill in the kilos and buying price to see your profit.": [
    "Ilagay ang kilo at presyo ng bili para makita ang iyong kita.",
    "Ibutang ang kilo ug presyo sa pagpalit aron makita ang imong ganansya.",
  ],
  "EXPECTED PROFIT": ["INAASAHANG KITA", "GIDAHOM NGA GANANSYA"],
  "EXPECTED LOSS": ["INAASAHANG LUGI", "GIDAHOM NGA PILDI"],
  "{kg} kg sold at {price}/kg": ["{kg} kg na naibenta sa {price}/kg", "{kg} kg nga nabaligya sa {price}/kg"],
  "margin": ["tubo", "tubo"],
  "Total cost": ["Kabuuang gastos", "Tibuok gasto"],
  "Expected sales": ["Inaasahang benta", "Gidahom nga halin"],
  "Break-even price": ["Presyong walang lugi", "Presyo nga walay pildi"],
  "Profit per kg": ["Kita kada kg", "Ganansya matag kg"],
  // Itemized costs and markup
  "Other costs for this batch": ["Ibang gastos para sa batch na ito", "Ubang gasto para niini nga batch"],
  "leave blank if none": ["iwanang blangko kung wala", "biyai nga blangko kung wala"],
  "Ice": ["Yelo", "Yelo"],
  "Transport from the fish port": ["Pamasahe mula sa bagsakan", "Plete gikan sa bagsakan"],
  "Stall rent / market fee": ["Upa sa puwesto / bayad sa palengke", "Abang sa puwesto / bayad sa merkado"],
  "Helper / labor": ["Katulong / trabahador", "Katabang / trabahante"],
  "Plastic bags / packaging": ["Plastik / pambalot", "Plastik / putos"],
  "Electricity / water": ["Kuryente / tubig", "Kuryente / tubig"],
  "Other": ["Iba pa", "Uban pa"],
  "What is the other cost?": ["Ano ang ibang gastos?", "Unsa ang ubang gasto?"],
  "e.g. scale fee, cleaning": ["hal. bayad sa timbangan, paglilinis", "pananglitan bayad sa timbangan, paglimpyo"],
  "Costs can't be negative.": ["Hindi puwedeng negatibo ang gastos.", "Dili pwede negatibo ang gasto."],
  "Fish ({kg} kg × {price})": ["Isda ({kg} kg × {price})", "Isda ({kg} kg × {price})"],
  "Your cost per kg": ["Iyong gastos kada kg", "Imong gasto matag kg"],
  "Your markup": ["Iyong patong", "Imong patong"],
  "Fair": ["Patas", "Patas"],
  "High": ["Mataas", "Taas"],
  "Too high": ["Sobrang taas", "Taas kaayo"],
  "Below your cost": ["Mas mababa sa iyong gastos", "Mas ubos sa imong gasto"],
  "Up to {fair} markup is fair.": ["Patas ang patong na hanggang {fair}.", "Patas ang patong hangtod {fair}."],
  "Above the fair {fair}. Be ready to explain why (e.g. low catch, bad weather).": [
    "Lampas sa patas na {fair}. Maging handang ipaliwanag kung bakit (hal. kaunting huli, masamang panahon).",
    "Labaw sa patas nga {fair}. Andam nga ipasabot ngano (pananglitan gamay nga kuha, daotang panahon).",
  ],
  "Above {high}: buyers and inspectors may see this as overpricing.": [
    "Lampas sa {high}: maaaring ituring itong overpricing ng mamimili at inspektor.",
    "Labaw sa {high}: mahimong isipon kini nga overpricing sa mamalit ug inspektor.",
  ],
  "You sell for less than your cost of {cost}/kg.": [
    "Mas mababa ang benta mo kaysa sa iyong gastos na {cost}/kg.",
    "Mas ubos ang imong baligya kaysa sa imong gasto nga {cost}/kg.",
  ],
  "Where your money goes": ["Saan napupunta ang pera mo", "Asa moadto ang imong kwarta"],
  "Suggested selling price: {price}/kg": ["Iminumungkahing presyo ng benta: {price}/kg", "Gisugyot nga presyo sa baligya: {price}/kg"],
  "Your cost {cost}/kg + a fair {fair} markup.": [
    "Iyong gastos na {cost}/kg + patas na {fair} na patong.",
    "Imong gasto nga {cost}/kg + patas nga {fair} nga patong.",
  ],
  "Your cost {cost}/kg + {fair} markup would be {fairPrice}, which is above the LGU price, so the LGU price is suggested (markup {markup}).": [
    "Ang iyong gastos na {cost}/kg + {fair} na patong ay {fairPrice}, lampas sa presyo ng LGU, kaya ang presyo ng LGU ang iminumungkahi (patong {markup}).",
    "Ang imong gasto nga {cost}/kg + {fair} nga patong kay {fairPrice}, labaw sa presyo sa LGU, busa ang presyo sa LGU ang gisugyot (patong {markup}).",
  ],
  "Use this price": ["Gamitin ang presyong ito", "Gamita kini nga presyo"],
  // Profit Helper -> Submit Suggested Price
  "Suggest a price to the LGU": ["Magmungkahi ng presyo sa LGU", "Pagsugyot og presyo sa LGU"],
  "Your cost {cost}/kg + {fair} markup = {price}/kg. Send it as your suggested price, with your costs as the explanation.": [
    "Iyong gastos na {cost}/kg + {fair} na patong = {price}/kg. Ipadala ito bilang iyong mungkahing presyo, kasama ang iyong mga gastos bilang paliwanag.",
    "Imong gasto nga {cost}/kg + {fair} nga patong = {price}/kg. Ipadala kini isip imong gisugyot nga presyo, uban ang imong mga gasto isip pasabot.",
  ],
  "The LGU price doesn't cover your costs. Tell the LGU: your cost {cost}/kg + {fair} markup = {price}/kg.": [
    "Hindi sapat ang presyo ng LGU sa iyong gastos. Sabihin sa LGU: iyong gastos na {cost}/kg + {fair} na patong = {price}/kg.",
    "Dili igo ang presyo sa LGU sa imong gasto. Isulti sa LGU: imong gasto nga {cost}/kg + {fair} nga patong = {price}/kg.",
  ],
  "Use {price} as my suggested price": ["Gamitin ang {price} bilang mungkahi kong presyo", "Gamita ang {price} isip akong gisugyot nga presyo"],
  "From your Profit Helper: your cost per kg plus a fair markup. Check the price, choose a reason, then submit.": [
    "Mula sa iyong Profit Helper: iyong gastos kada kg at patas na patong. Suriin ang presyo, pumili ng dahilan, saka ipadala.",
    "Gikan sa imong Profit Helper: imong gasto matag kg ug patas nga patong. Susiha ang presyo, pilia ang rason, dayon ipadala.",
  ],
  // Profit Helper formulas
  "{sales} expected sales − {cost} total cost": ["{sales} inaasahang benta − {cost} kabuuang gastos", "{sales} gidahom nga halin − {cost} tibuok gasto"],
  "{kg} kg × {price} fish + {other} other costs": ["{kg} kg × {price} isda + {other} ibang gastos", "{kg} kg × {price} isda + {other} ubang gasto"],
  "{kg} kg you can sell × {price}": ["{kg} kg na mabebenta × {price}", "{kg} kg nga mabaligya × {price}"],
  "{cost} total cost ÷ {kg} kg you can sell": ["{cost} kabuuang gastos ÷ {kg} kg na mabebenta", "{cost} tibuok gasto ÷ {kg} kg nga mabaligya"],
  "{price} selling price − {cost} cost per kg": ["{price} presyo ng benta − {cost} gastos kada kg", "{price} presyo sa baligya − {cost} gasto matag kg"],
  "How these numbers are calculated": ["Paano kinukuwenta ang mga numerong ito", "Unsaon pagkuwenta niini nga mga numero"],
  "Kilos you can sell": ["Kilong mabebenta", "Kilo nga mabaligya"],
  "kilos bought − expected unsold or spoiled": ["kilong binili − inaasahang hindi mabebenta o masisira", "kilo nga gipalit − gidahom nga dili mabaligya o madunot"],
  "kilos bought × buying price + all other costs": ["kilong binili × presyo ng bili + lahat ng ibang gastos", "kilo nga gipalit × presyo sa pagpalit + tanang ubang gasto"],
  "kilos you can sell × selling price": ["kilong mabebenta × presyo ng benta", "kilo nga mabaligya × presyo sa baligya"],
  "Expected profit": ["Inaasahang kita", "Gidahom nga ganansya"],
  "expected sales − total cost": ["inaasahang benta − kabuuang gastos", "gidahom nga halin − tibuok gasto"],
  "total cost ÷ kilos you can sell (selling below this is a loss)": [
    "kabuuang gastos ÷ kilong mabebenta (lugi kapag mas mababa rito ang benta)",
    "tibuok gasto ÷ kilo nga mabaligya (pildi kung mas ubos niini ang baligya)",
  ],
  "Markup": ["Patong", "Patong"],
  "(selling price − cost per kg) ÷ cost per kg × 100": ["(presyo ng benta − gastos kada kg) ÷ gastos kada kg × 100", "(presyo sa baligya − gasto matag kg) ÷ gasto matag kg × 100"],
  "Margin": ["Tubo", "Tubo"],
  "profit ÷ sales × 100 (a 20% markup is a 16.7% margin)": ["kita ÷ benta × 100 (ang 20% na patong ay 16.7% na tubo)", "ganansya ÷ halin × 100 (ang 20% nga patong kay 16.7% nga tubo)"],
  "Suggested selling price": ["Iminumungkahing presyo ng benta", "Gisugyot nga presyo sa baligya"],
  "cost per kg × (1 + fair markup), no higher than the LGU price": ["gastos kada kg × (1 + patas na patong), hindi lalampas sa presyo ng LGU", "gasto matag kg × (1 + patas nga patong), dili molapas sa presyo sa LGU"],
  // Expected unsold from fish condition and end-of-day records
  "Condition of the fish when bought": ["Kondisyon ng isda nang bilhin", "Kahimtang sa isda sa pagpalit"],
  "Very fresh (bright eyes, red gills, firm)": ["Napakasariwa (makinang ang mata, pula ang hasang, matigas)", "Presko kaayo (sinaw ang mata, pula ang hasang, gahi)"],
  "Fresh": ["Sariwa", "Presko"],
  "Fair (soft, dull eyes)": ["Katamtaman (malambot, malabo ang mata)", "Kasarangan (humok, lubog ang mata)"],
  "Poor": ["Mahina ang kalidad", "Daotan ang kalidad"],
  "From your last {n} end-of-day records of this fish in this condition (last {days} days).": [
    "Mula sa iyong huling {n} talaan sa pagsasara para sa isdang ito sa ganitong kondisyon (huling {days} araw).",
    "Gikan sa imong katapusang {n} ka rekord sa pagsira para niining isdaa niini nga kahimtang (katapusang {days} ka adlaw).",
  ],
  "Average of {n} end-of-day records from all vendors for this fish in this condition (last {days} days).": [
    "Karaniwan ng {n} talaan sa pagsasara mula sa lahat ng tindero para sa isdang ito sa ganitong kondisyon (huling {days} araw).",
    "Kasagaran sa {n} ka rekord sa pagsira gikan sa tanang mamaligya para niining isdaa niini nga kahimtang (katapusang {days} ka adlaw).",
  ],
  "Starting value for fish in this condition, set by the Administrator. It learns from end-of-day records below.": [
    "Panimulang halaga para sa isdang nasa ganitong kondisyon, itinakda ng Administrator. Natututo ito mula sa mga talaan sa pagsasara sa ibaba.",
    "Sinugdanang kantidad para sa isda niini nga kahimtang, gitakda sa Administrator. Makakat-on kini gikan sa mga rekord sa pagsira sa ubos.",
  ],
  "End-of-day record": ["Talaan sa pagsasara", "Rekord sa pagsira"],
  "At closing, record how much {fish} was left unsold or spoiled. The Profit Helper learns your expected unsold % from these records.": [
    "Sa pagsasara, itala kung gaano karaming {fish} ang hindi nabenta o nasira. Natututo ang Profit Helper ng iyong inaasahang % na hindi mabebenta mula sa mga talaang ito.",
    "Sa pagsira, irekord pila ka {fish} ang wala mabaligya o nadunot. Makakat-on ang Profit Helper sa imong gidahom nga % nga dili mabaligya gikan niini nga mga rekord.",
  ],
  "fish": ["isda", "isda"],
  "Kilos bought today": ["Kilong binili ngayon", "Kilo nga gipalit karon"],
  "Kilos left unsold or spoiled": ["Kilong hindi nabenta o nasira", "Kilo nga wala mabaligya o nadunot"],
  "Condition when bought": ["Kondisyon nang bilhin", "Kahimtang sa pagpalit"],
  "Left today: {left} kg ÷ {bought} kg × 100 = {pct}%": ["Natira ngayon: {left} kg ÷ {bought} kg × 100 = {pct}%", "Nabilin karon: {left} kg ÷ {bought} kg × 100 = {pct}%"],
  "Save end-of-day record": ["I-save ang talaan sa pagsasara", "I-save ang rekord sa pagsira"],
  "Your recent records for this fish": ["Iyong mga bagong talaan para sa isdang ito", "Imong bag-ong mga rekord para niining isdaa"],
  "Remove": ["Alisin", "Kuhaa"],
  "Saved. Your expected unsold % now learns from this record.": [
    "Na-save. Natututo na ang iyong inaasahang % na hindi mabebenta mula sa talaang ito.",
    "Na-save. Makakat-on na ang imong gidahom nga % nga dili mabaligya gikan niini nga rekord.",
  ],
  // Logout confirmation (all dashboards)
  "Log out?": ["Mag-logout?", "Mo-logout?"],
  "Do you really want to log out?": ["Sigurado ka bang gusto mong mag-logout?", "Sigurado ka nga gusto nimo mo-logout?"],
  "Log out": ["Mag-logout", "Mo-logout"],
  "Stay logged in": ["Manatiling naka-login", "Magpabilin nga naka-login"],
  "Markup limits: fair up to {fair}, too high above {high}.": [
    "Hangganan ng patong: patas hanggang {fair}, sobrang taas kapag lampas {high}.",
    "Utlanan sa patong: patas hangtod {fair}, taas kaayo kung labaw {high}.",
  ],
  "Basis: {basis}": ["Batayan: {basis}", "Basehan: {basis}"],
  "These are default values set by the Administrator.": [
    "Ito ay mga default na halaga na itinakda ng Administrator.",
    "Kini mga default nga kantidad nga gibutang sa Administrator.",
  ],
  "Suggested price": ["Iminumungkahing presyo", "Gisugyot nga presyo"],
  "Sell between {low} and {high} per kg. You cover your costs and stay within the LGU price.": [
    "Magbenta sa pagitan ng {low} at {high} kada kg. Bawi ang gastos mo at pasok sa presyo ng LGU.",
    "Ibaligya tali sa {low} ug {high} matag kg. Mabawi nimo ang gasto ug sulod ra sa presyo sa LGU.",
  ],
  "The LGU price doesn't cover your costs": ["Hindi sapat ang presyo ng LGU sa iyong gastos", "Dili igo ang presyo sa LGU sa imong gasto"],
  "To break even at {price}/kg, buy at {max}/kg or less, or lower your other costs.": [
    "Para walang lugi sa {price}/kg, bumili sa {max}/kg pababa, o bawasan ang ibang gastos.",
    "Aron walay pildi sa {price}/kg, palit sa {max}/kg paubos, o pakunhuran ang ubang gasto.",
  ],
  "Your other costs are too high for this amount of fish. Buy more kilos or lower your costs.": [
    "Masyadong mataas ang ibang gastos para sa dami ng isda. Bumili ng mas maraming kilo o bawasan ang gastos.",
    "Taas kaayo ang ubang gasto para sa gidaghanon sa isda. Palit og mas daghang kilo o pakunhuran ang gasto.",
  ],
  "Above the LGU price": ["Lampas sa presyo ng LGU", "Labaw sa presyo sa LGU"],
  "Your price is {diff}/kg higher than the LGU price. Buyers and inspectors may see this as overpricing.": [
    "Mas mataas ng {diff}/kg ang presyo mo kaysa sa LGU. Maaaring ituring itong overpricing ng mamimili at inspektor.",
    "Mas taas og {diff}/kg ang imong presyo kaysa sa LGU. Mahimong isipon kini nga overpricing sa mamalit ug inspektor.",
  ],
  "Price outlook (next 7 days)": ["Takbo ng presyo (susunod na 7 araw)", "Dagan sa presyo (sunod nga 7 ka adlaw)"],
  "Checking the forecast…": ["Tinitingnan ang forecast…", "Gitan-aw ang forecast…"],
  "No forecast yet for this fish. It needs more price history.": [
    "Wala pang forecast para sa isdang ito. Kailangan pa ng mas maraming presyo.",
    "Wala pay forecast para niining isdaa. Kinahanglan pa og daghang presyo.",
  ],
  "Prices are expected to rise about {pct}% (around {avg}/kg). A good time to stock up, since your fish may sell higher.": [
    "Inaasahang tataas ang presyo nang mga {pct}% (mga {avg}/kg). Magandang mag-imbak ngayon dahil puwedeng mas mahal ang benta.",
    "Gidahom nga mosaka ang presyo og mga {pct}% (mga {avg}/kg). Maayo nga mopalit og daghan karon kay mahimong mas mahal ang baligya.",
  ],
  "Prices are expected to drop about {pct}% (around {avg}/kg). Buy only what you can sell soon.": [
    "Inaasahang bababa ang presyo nang mga {pct}% (mga {avg}/kg). Bumili lang ng kaya mong ibenta agad.",
    "Gidahom nga mous-os ang presyo og mga {pct}% (mga {avg}/kg). Palit lang sa imong mabaligya dayon.",
  ],
  "Prices should stay about the same (around {avg}/kg).": [
    "Halos hindi magbabago ang presyo (mga {avg}/kg).",
    "Halos dili mausab ang presyo (mga {avg}/kg).",
  ],
  "For planning only. Nothing here is saved or shared with the LGU.": [
    "Para sa pagpaplano lamang. Walang nase-save o ibinabahagi sa LGU.",
    "Para sa pagplano lamang. Walay ma-save o ipaambit sa LGU.",
  ],
  "Save to History": ["I-save sa Kasaysayan", "I-save sa Kasaysayan"],
  "Saving…": ["Sine-save…", "Gi-save…"],
  "My Saved Calculations": ["Aking mga Na-save na Kuwenta", "Akong mga Na-save nga Kuwenta"],
  "Saved calculations appear here, so you can look back at your pricing.": [
    "Dito makikita ang mga na-save mong kuwenta.",
    "Diri makita ang imong mga na-save nga kuwenta.",
  ],
  "Calculation saved to your history.": ["Na-save ang kuwenta.", "Na-save ang kuwenta."],

  // Suggested prices
  "Think the official price doesn't match what you're seeing at the market? Suggest a price for LGU review.": [
    "Hindi ba tugma ang opisyal na presyo sa nakikita mo sa palengke? Magmungkahi ng presyo para suriin ng LGU.",
    "Dili ba motakdo ang opisyal nga presyo sa imong makita sa merkado? Pagsugyot og presyo aron susihon sa LGU.",
  ],
  "New Suggestion": ["Bagong Mungkahi", "Bag-ong Sugyot"],
  "Submitted suggestions are reviewed by an LGU officer.": ["Sinusuri ng LGU officer ang bawat mungkahi.", "Gisusi sa LGU officer ang matag sugyot."],
  "Current Suggested Price": ["Kasalukuyang Mungkahing Presyo", "Gisugyot nga Presyo Karon"],
  "LGU Validated": ["Beripikado ng LGU", "Gi-verify sa LGU"],
  "Your Suggested Price per KG": ["Iyong Mungkahing Presyo kada KG", "Imong Gisugyot nga Presyo matag KG"],
  "⚠ This is {pct}% above the current suggested price. Adding a comment helps the LGU officer understand why.": [
    "⚠ Ito ay {pct}% mas mataas sa kasalukuyang mungkahing presyo. Makakatulong ang komento para maintindihan ng LGU officer kung bakit.",
    "⚠ Kini {pct}% mas taas sa gisugyot nga presyo karon. Makatabang ang komento aron masabtan sa LGU officer ngano.",
  ],
  "⚠ This is {pct}% below the current suggested price. Adding a comment helps the LGU officer understand why.": [
    "⚠ Ito ay {pct}% mas mababa sa kasalukuyang mungkahing presyo. Makakatulong ang komento para maintindihan ng LGU officer kung bakit.",
    "⚠ Kini {pct}% mas ubos sa gisugyot nga presyo karon. Makatabang ang komento aron masabtan sa LGU officer ngano.",
  ],
  "Comment (optional)": ["Komento (opsyonal)", "Komento (opsyonal)"],
  "Explain the market conditions or price difference": [
    "Ipaliwanag ang kalagayan ng palengke o ang pagkakaiba ng presyo",
    "Ipasabot ang kahimtang sa merkado o ang kalainan sa presyo",
  ],
  "Your suggestion will be saved and forwarded to the LGU for review.": [
    "Ise-save ang iyong mungkahi at ipapasa sa LGU para suriin.",
    "I-save ang imong sugyot ug ipasa sa LGU aron susihon.",
  ],
  "Submit Suggestion": ["Ipasa ang Mungkahi", "Ipasa ang Sugyot"],
  "Submitting...": ["Ipinapasa...", "Gipasa..."],
  "Suggested price saved and submitted for LGU review.": [
    "Na-save at naipasa sa LGU ang iyong mungkahi.",
    "Na-save ug napasa sa LGU ang imong sugyot.",
  ],
  "Track the status of every price you've suggested to the LGU.": [
    "Subaybayan ang estado ng bawat presyong iminungkahi mo sa LGU.",
    "Sundan ang kahimtang sa matag presyo nga imong gisugyot sa LGU.",
  ],
  "DATE": ["PETSA", "PETSA"],
  "SUGGESTED PRICE": ["MUNGKAHING PRESYO", "GISUGYOT NGA PRESYO"],
  "COMMENT": ["KOMENTO", "KOMENTO"],
  "LGU FEEDBACK": ["TUGON NG LGU", "TUBAG SA LGU"],
  "ACTIONS": ["AKSYON", "AKSYON"],
  "Hover or tap a point to see that day's price.": [
    "Pindutin o itapat ang cursor sa tuldok para makita ang presyo sa araw na iyon.",
    "Pindota o itutok ang cursor sa tulbok aron makita ang presyo niadtong adlawa.",
  ],
  "Announcements": ["Mga Anunsyo", "Mga Pahibalo gikan sa Admin"],
  "Pending Review": ["Naghihintay ng Pagsusuri", "Naghulat sa Pagsusi"],
  "Submitted": ["Naipasa", "Napasa"],
  "Fish Prices": ["Presyo ng Isda", "Presyo sa Isda"],
  "Suggested Prices": ["Mga Iminungkahing Presyo", "Mga Gisugyot nga Presyo"],
  "Used": ["Ginamit", "Gigamit"],
  "Reviewed": ["Nasuri na", "Nasusi na"],
  "Adopted": ["Tinanggap", "Gidawat"],
  "Rejected": ["Hindi tinanggap", "Wala gidawat"],
  "Withdrawn": ["Binawi", "Gibawi"],
  "Edit": ["I-edit", "Usba"],
  "Withdraw": ["Bawiin", "Bawia"],
  "Please confirm": ["Pakikumpirma", "Palihug kumpirmaha"],
  "Save": ["I-save", "I-save"],
  "Cancel": ["Kanselahin", "Kanselahon"],
  "Enter a price greater than zero.": ["Maglagay ng presyong higit sa zero.", "Pagbutang og presyo nga labaw sa zero."],
  "Suggestion updated.": ["Na-update ang mungkahi.", "Na-update ang sugyot."],
  "Suggestion withdrawn.": ["Binawi ang mungkahi.", "Gibawi ang sugyot."],
  "Withdraw your {fish} suggestion? The LGU will no longer review it.": [
    "Bawiin ang iyong mungkahi para sa {fish}? Hindi na ito susuriin ng LGU.",
    "Bawion ang imong sugyot para sa {fish}? Dili na kini susihon sa LGU.",
  ],
  "You can edit or withdraw a suggestion until the LGU reviews it.": [
    "Maaari mong i-edit o bawiin ang mungkahi hangga't hindi pa ito nasusuri ng LGU.",
    "Mahimo nimong usbon o bawion ang sugyot samtang wala pa kini masusi sa LGU.",
  ],
  "You haven't submitted any suggestions yet.": ["Wala ka pang naipapasang mungkahi.", "Wala ka pay napasa nga sugyot."],

  // Notifications
  "Updates about your suggestions and today's official prices.": [
    "Mga balita tungkol sa iyong mungkahi at opisyal na presyo ngayon.",
    "Mga balita bahin sa imong sugyot ug opisyal nga presyo karon.",
  ],
  "You're all caught up.": ["Wala nang bagong abiso.", "Wala nay bag-ong pahibalo."],

  // Help page
  "A quick walkthrough of everything you can do in AquaTimbang.": [
    "Maikling gabay sa lahat ng magagawa mo sa AquaTimbang.",
    "Mubo nga giya sa tanan nimong mahimo sa AquaTimbang.",
  ],
  "Check today's prices": ["Tingnan ang presyo ngayon", "Tan-awa ang presyo karon"],
  "Open Current Fish Prices to see LGU-validated rates for every species before you head to the market.": [
    "Buksan ang Kasalukuyang Presyo ng Isda para makita ang opisyal na presyo bago ka pumunta sa palengke.",
    "Ablihi ang Presyo sa Isda Karon aron makita ang opisyal nga presyo sa dili pa ka moadto sa merkado.",
  ],
  "Compute a fair price": ["Kuwentahin ang patas na presyo", "Kuwentaha ang patas nga presyo"],
  "Use the Fair Price Calculator — enter the weight you're selling and it multiplies it by the official rate automatically.": [
    "Gamitin ang Calculator ng Patas na Presyo — ilagay ang timbang at kusa itong imu-multiply sa opisyal na presyo.",
    "Gamita ang Calculator sa Patas nga Presyo — ibutang ang timbang ug kusa kini nga i-multiply sa opisyal nga presyo.",
  ],
  "Suggest a correction": ["Magmungkahi ng pagwawasto", "Pagsugyot og pagtul-id"],
  "If a price looks off, go to Submit Suggested Price. Add a comment explaining why so the LGU officer has context.": [
    "Kung mukhang mali ang presyo, pumunta sa Magmungkahi ng Presyo at magdagdag ng komento kung bakit.",
    "Kung murag sayop ang presyo, adto sa Mosugyot og Presyo ug pagdugang og komento ngano.",
  ],
  "Track your suggestions": ["Subaybayan ang iyong mungkahi", "Sundan ang imong mga sugyot"],
  "My Suggested Prices shows the status of everything you've submitted, plus any feedback from the LGU officer.": [
    "Makikita sa Aking mga Mungkahing Presyo ang estado ng iyong mga ipinasa at ang tugon ng LGU officer.",
    "Makita sa Akong mga Gisugyot nga Presyo ang kahimtang sa imong gipasa ug ang tubag sa LGU officer.",
  ],
  "Compare with other vendors": ["Ihambing sa ibang tindero", "Itandi sa ubang tindero"],
  "Community Average shows what other vendors are suggesting, so you can see if your numbers line up.": [
    "Ipinapakita ng Karaniwang Presyo ng Komunidad ang mungkahi ng ibang tindero.",
    "Gipakita sa Kasagaran nga Presyo sa Komunidad ang mga sugyot sa ubang tindero.",
  ],
  "Watch the forecast": ["Tingnan ang pagtataya", "Tan-awa ang tagna"],
  "Price Forecast gives you a short-term projection so you can plan ahead for buying or selling.": [
    "Nagbibigay ang Pagtataya ng Presyo ng tantiya sa mga susunod na araw para makapagplano ka.",
    "Naghatag ang Tagna sa Presyo og banabana sa sunod nga mga adlaw aron makaplano ka.",
  ],
  "Still need help?": ["Kailangan pa ng tulong?", "Nanginahanglan pa og tabang?"],
  "Visit your local LGU office or reach out through the market coordinator for further assistance.": [
    "Pumunta sa inyong LGU office o makipag-ugnayan sa market coordinator.",
    "Adto sa inyong LGU office o kontaka ang market coordinator.",
  ],

  // Profile: fish sold
  "Fish I Sell": ["Mga Isdang Tinda Ko", "Mga Isda nga Akong Gibaligya"],
  "These appear first on your dashboard.": ["Una itong lalabas sa iyong dashboard.", "Kini ang unang makita sa imong dashboard."],
  "Save Fish List": ["I-save ang Listahan", "I-save ang Lista"],
  "Your fish list was saved.": ["Na-save ang listahan ng iyong isda.", "Na-save ang lista sa imong isda."],
  // Price Forecast and "Why is the price changing?"
  "Short-term price estimates to help you decide when to sell.": ["Panandaliang tantiya ng presyo para matulungan kang magpasya kung kailan magbebenta.", "Mubong tantiya sa presyo aron makatabang nimo sa pagdesisyon kanus-a mobaligya."],
  "Short-term price forecasts from published prices and external factors (SARIMAX).": ["Panandaliang pagtataya ng presyo mula sa nailathalang presyo at panlabas na salik (SARIMAX).", "Mubong tagna sa presyo gikan sa gipatik nga presyo ug gawas nga hinungdan (SARIMAX)."],
  "Fish species": ["Uri ng isda", "Klase sa isda"],
  "No fish species": ["Walang uri ng isda", "Walay klase sa isda"],
  "Municipality": ["Munisipyo", "Munisipyo"],
  "Forecast period": ["Panahon ng pagtataya", "Gidugayon sa tagna"],
  "Next {n} days": ["Susunod na {n} araw", "Sunod nga {n} ka adlaw"],
  "Estimates only — not official LGU prices": ["Tantiya lamang — hindi opisyal na presyo ng LGU", "Tantiya lang — dili opisyal nga presyo sa LGU"],
  "Forecasts show the most likely price and a 95% range. Real prices can fall outside it during unusual market events.": ["Ipinapakita ng pagtataya ang pinakamalamang na presyo at 95% na saklaw. Maaaring lumabas dito ang totoong presyo kapag may di-pangkaraniwang pangyayari sa merkado.", "Gipakita sa tagna ang labing posibleng presyo ug 95% nga gilapdon. Ang tinuod nga presyo mahimong molapas niini kung adunay dili kasagaran nga panghitabo sa merkado."],
  "Running the forecast model…": ["Pinapatakbo ang modelo ng pagtataya…", "Gipadagan ang modelo sa tagna…"],
  "The first forecast after new prices are published can take up to a minute.": ["Ang unang pagtataya pagkatapos mailathala ang bagong presyo ay maaaring tumagal nang hanggang isang minuto.", "Ang unang tagna human mapatik ang bag-ong presyo mahimong moabot og usa ka minuto."],
  "Select a fish species to see its forecast.": ["Pumili ng uri ng isda para makita ang pagtataya nito.", "Pilia ang klase sa isda aron makita ang tagna niini."],
  "Latest Published Price": ["Pinakabagong Nailathalang Presyo", "Pinakabag-ong Gipatik nga Presyo"],
  "Forecast for {date}": ["Pagtataya para sa {date}", "Tagna para sa {date}"],
  "range": ["saklaw", "gilapdon"],
  "Forecast Accuracy (MAPE)": ["Katumpakan ng Pagtataya (MAPE)", "Kasaktuhan sa Tagna (MAPE)"],
  "Average error on the last {n} days": ["Karaniwang mali sa huling {n} araw", "Kasagarang sayop sa katapusang {n} ka adlaw"],
  "Not measured for trend lines": ["Hindi sinusukat para sa trend line", "Wala gisukod para sa trend line"],
  "Model": ["Modelo", "Modelo"],
  "Trend": ["Takbo", "Dagan"],
  "Last {past} days of published prices and the next {next} days": ["Huling {past} araw ng nailathalang presyo at ang susunod na {next} araw", "Katapusang {past} ka adlaw sa gipatik nga presyo ug ang sunod nga {next} ka adlaw"],
  "Forecast exported.": ["Na-export ang pagtataya.", "Na-export ang tagna."],
  "Export CSV": ["I-export ang CSV", "I-export ang CSV"],
  "Published price": ["Nailathalang presyo", "Gipatik nga presyo"],
  "Forecast": ["Pagtataya", "Tagna"],
  "95% range": ["95% na saklaw", "95% nga gilapdon"],
  "95% RANGE": ["95% NA SAKLAW", "95% NGA GILAPDON"],
  "Insight": ["Obserbasyon", "Obserbasyon"],
  "{fish} is expected to stay about the same over the next {n} days, ": ["Inaasahang halos hindi magbabago ang {fish} sa susunod na {n} araw, ", "Gidahom nga halos dili mausab ang {fish} sa sunod nga {n} ka adlaw, "],
  "{fish} is expected to rise by about {pct}% over the next {n} days, ": ["Inaasahang tataas ang {fish} nang mga {pct}% sa susunod na {n} araw, ", "Gidahom nga mosaka ang {fish} og mga {pct}% sa sunod nga {n} ka adlaw, "],
  "{fish} is expected to ease by about {pct}% over the next {n} days, ": ["Inaasahang bababa ang {fish} nang mga {pct}% sa susunod na {n} araw, ", "Gidahom nga moubos ang {fish} og mga {pct}% sa sunod nga {n} ka adlaw, "],
  "ending near {price} per kilogram (likely between {low} and {high}).": ["at aabot sa mga {price} bawat kilo (malamang nasa pagitan ng {low} at {high}).", "ug moabot sa mga {price} kada kilo (posibleng tali sa {low} ug {high})."],
  "The highest price is expected on {date}, at about {price}.": ["Inaasahang pinakamataas ang presyo sa {date}, sa mga {price}.", "Gidahom nga pinakataas ang presyo sa {date}, mga {price}."],
  "External Factors": ["Panlabas na Salik", "Gawas nga Hinungdan"],
  "Effect of each factor found by the model": ["Epekto ng bawat salik na nakita ng modelo", "Epekto sa matag hinungdan nga nakita sa modelo"],
  "No external factors were used — the forecast is based on price history only.": ["Walang ginamit na panlabas na salik — batay lamang ang pagtataya sa nakaraang presyo.", "Walay gigamit nga gawas nga hinungdan — ang tagna gibase lang sa kanhing presyo."],
  "External factors are only used by the SARIMAX model.": ["Ang SARIMAX model lang ang gumagamit ng panlabas na salik.", "Ang SARIMAX model ra ang mogamit og gawas nga hinungdan."],
  "Fuel price": ["Presyo ng krudo", "Presyo sa krudo"],
  "Rainy weather": ["Maulang panahon", "Ulanong panahon"],
  "Stormy weather": ["Mabagyong panahon", "Bagyohon nga panahon"],
  "Holiday": ["Pista opisyal", "Holiday"],
  "Each ₱1/liter rise in fuel raises the price by about {amount}.": ["Bawat ₱1/litro na pagtaas ng krudo ay nagpapataas sa presyo nang mga {amount}.", "Matag ₱1/litro nga pagsaka sa krudo mopataas sa presyo og mga {amount}."],
  "Each ₱1/liter rise in fuel lowers the price by about {amount}.": ["Bawat ₱1/litro na pagtaas ng krudo ay nagpapababa sa presyo nang mga {amount}.", "Matag ₱1/litro nga pagsaka sa krudo mopaubos sa presyo og mga {amount}."],
  "{factor} raises the price by about {amount}.": ["Ang {factor} ay nagpapataas sa presyo nang mga {amount}.", "Ang {factor} mopataas sa presyo og mga {amount}."],
  "{factor} lowers the price by about {amount}.": ["Ang {factor} ay nagpapababa sa presyo nang mga {amount}.", "Ang {factor} mopaubos sa presyo og mga {amount}."],
  "Model Details": ["Detalye ng Modelo", "Detalye sa Modelo"],
  "How this forecast was made": ["Paano ginawa ang pagtatayang ito", "Giunsa paghimo kining tagna"],
  "Training data": ["Datos na pinag-aralan", "Datos nga gitun-an"],
  "{n} days": ["{n} araw", "{n} ka adlaw"],
  "Generated": ["Ginawa noong", "Gihimo niadtong"],
  "Confidence level": ["Antas ng kumpiyansa", "Lebel sa kasiguroan"],
  "Daily Forecast": ["Araw-araw na Pagtataya", "Adlaw-adlaw nga Tagna"],
  "Most likely price and 95% range per day": ["Pinakamalamang na presyo at 95% na saklaw bawat araw", "Labing posibleng presyo ug 95% nga gilapdon matag adlaw"],
  "FORECAST / KG": ["PAGTATAYA / KILO", "TAGNA / KILO"],
  "Why is the price changing?": ["Bakit nagbabago ang presyo?", "Nganong nausab ang presyo?"],
  "Based on recorded weather, fuel prices, holidays and BFAR closed fishing seasons": ["Batay sa naitalang panahon, presyo ng krudo, pista opisyal at saradong panahon ng pangingisda ng BFAR", "Gibase sa natala nga panahon, presyo sa krudo, holiday ug sirado nga panahon sa pangisda sa BFAR"],
  "Checking what affected the price…": ["Sinusuri kung ano ang nakaapekto sa presyo…", "Gisusi kung unsay nakaapekto sa presyo…"],
  "Steady": ["Hindi nagbago", "Wala nausab"],
  "Compared {from} with {to}.": ["Ikinumpara ang {from} sa {to}.", "Gikumpara ang {from} sa {to}."],
  "No weather, fuel, holiday or closed-season records match this period. Logging External Factors daily gives better explanations.": ["Walang tala ng panahon, krudo, pista opisyal o saradong panahon para sa panahong ito. Mas maganda ang paliwanag kung araw-araw itinatala ang Panlabas na Salik.", "Walay rekord sa panahon, krudo, holiday o sirado nga panahon niining yugtoa. Mas maayo ang pagpasabot kung adlaw-adlaw itala ang Gawas nga Hinungdan."],
  "Pushes price up": ["Nagpapataas ng presyo", "Mopataas sa presyo"],
  "Pushes price down": ["Nagpapababa ng presyo", "Mopaubos sa presyo"],
  "Likely reason": ["Malamang na dahilan", "Posibleng hinungdan"],
  "These are possible reasons based on recorded data, not proof. Closed season dates come from BFAR and may change each year.": ["Ito ay mga posibleng dahilan batay sa naitalang datos, hindi patunay. Ang petsa ng saradong panahon ay mula sa BFAR at maaaring magbago bawat taon.", "Kini mga posibleng hinungdan base sa natala nga datos, dili pamatuod. Ang petsa sa sirado nga panahon gikan sa BFAR ug mahimong mausab matag tuig."],
  // Notifications
  "Today": ["Ngayong araw", "Karon nga adlaw"],
  "Yesterday": ["Kahapon", "Kagahapon"],
  "Earlier": ["Mas maaga", "Sa miaging mga adlaw"],
  "Restore Dismissed": ["Ibalik ang mga Itinago", "Ibalik ang mga Gitago"],
  "Read announcement": ["Basahin ang anunsyo", "Basaha ang pahibalo"],
  "Open": ["Buksan", "Ablihi"],
  "Dismiss": ["Itago", "Itago"],
  "Announcement": ["Anunsyo", "Pahibalo"],
  "from": ["mula kay", "gikan kang"],
  "Messages": ["Mga Mensahe", "Mga Mensahe"],
  "New": ["Bago", "Bag-o"],
  // Login and Register
  "(optional)": ["(opsyonal)", "(opsyonal)"],
  "Account Details": ["Detalye ng Account", "Detalye sa Account"],
  "AquaTimbang publishes LGU-validated fish prices so vendors and buyers work from the same official rates.": ["Inilalathala ng AquaTimbang ang mga presyo ng isda na sinuri ng LGU para iisa ang opisyal na presyong batayan ng mga tindero at mamimili.", "Gipatik sa AquaTimbang ang mga presyo sa isda nga gisusi sa LGU aron parehas ang opisyal nga presyo nga basehan sa mga tindero ug mamalitay."],
  "At least 8 characters": ["Hindi bababa sa 8 character", "Labing menos 8 ka character"],
  "Choose a username": ["Pumili ng username", "Pagpili og username"],
  "Choose every fish you usually sell. Their prices will appear first on your dashboard.": ["Piliin ang lahat ng isdang karaniwan mong ibinebenta. Unang lalabas ang presyo nila sa iyong dashboard.", "Pilia ang tanang isda nga kasagaran nimong gibaligya. Mauna kini nga makita sa imong dashboard."],
  "Confirm Password": ["Kumpirmahin ang Password", "Kumpirmaha ang Password"],
  "Contact & Location": ["Contact at Lokasyon", "Contact ug Lokasyon"],
  "Contact Number": ["Numero ng Telepono", "Numero sa Telepono"],
  "Create Account": ["Gumawa ng Account", "Paghimo og Account"],
  "Create your account": ["Gumawa ng iyong account", "Paghimo sa imong account"],
  "Date of Birth": ["Petsa ng Kapanganakan", "Petsa sa Pagkatawo"],
  "Department / Office": ["Departamento / Opisina", "Departamento / Opisina"],
  "Email Address": ["Email Address", "Email Address"],
  "Employee ID": ["Employee ID", "Employee ID"],
  "Enter your password": ["Ilagay ang iyong password", "Isulod ang imong password"],
  "Enter your username": ["Ilagay ang iyong username", "Isulod ang imong username"],
  "Enter your username and password.": ["Ilagay ang iyong username at password.", "Isulod ang imong username ug password."],
  "Enter your vendor permit number": ["Ilagay ang numero ng iyong vendor permit", "Isulod ang numero sa imong vendor permit"],
  "Every registration is reviewed by an Administrator before your account is activated.": ["Sinusuri ng Administrator ang bawat rehistro bago i-activate ang iyong account.", "Gisusi sa Administrator ang matag rehistro sa dili pa ma-activate ang imong account."],
  "Fair prices,": ["Patas na presyo,", "Patas nga presyo,"],
  "clearly shown.": ["malinaw na ipinapakita.", "klaro nga gipakita."],
  "Female": ["Babae", "Babaye"],
  "Male": ["Lalaki", "Lalaki"],
  "First Name": ["Pangalan", "Ngalan"],
  "Last Name": ["Apelyido", "Apelyido"],
  "Fish Price Transparency": ["Malinaw na Presyo ng Isda", "Klaro nga Presyo sa Isda"],
  "Fish Vendor Verification": ["Beripikasyon ng Tindero ng Isda", "Beripikasyon sa Tindero sa Isda"],
  "Fish You Sell": ["Isdang Ibinebenta Mo", "Isda nga Imong Gibaligya"],
  "Free to register": ["Libre ang pagrehistro", "Libre ang pagparehistro"],
  "Go to Login": ["Pumunta sa Login", "Adto sa Login"],
  "I agree to AquaTimbang's Privacy Policy and Terms of Use, and consent to my data being processed for account verification.": ["Sumasang-ayon ako sa Privacy Policy at Terms of Use ng AquaTimbang, at pumapayag akong gamitin ang aking datos para sa beripikasyon ng account.", "Mouyon ko sa Privacy Policy ug Terms of Use sa AquaTimbang, ug motugot ko nga gamiton ang akong datos para sa beripikasyon sa account."],
  "I am registering as:": ["Nagrerehistro ako bilang:", "Nagparehistro ko isip:"],
  "Join as a": ["Sumali bilang", "Moapil isip"],
  "registered user.": ["rehistradong user.", "rehistrado nga user."],
  "LGU Officer Verification": ["Beripikasyon ng LGU Officer", "Beripikasyon sa LGU Officer"],
  "Loading municipalities...": ["Kinukuha ang mga munisipyo...", "Gikuha ang mga munisipyo..."],
  "Log in instead": ["Mag-log in na lang", "Mag-log in na lang"],
  "Login": ["Login", "Login"],
  "Register": ["Magrehistro", "Magparehistro"],
  "Market name": ["Pangalan ng merkado", "Ngalan sa merkado"],
  "No municipalities available": ["Walang available na munisipyo", "Walay munisipyo nga available"],
  "Official Position": ["Opisyal na Posisyon", "Opisyal nga Posisyon"],
  "Other (not listed)": ["Iba pa (wala sa listahan)", "Uban pa (wala sa lista)"],
  "Password": ["Password", "Password"],
  "Password must be at least 8 characters.": ["Dapat hindi bababa sa 8 character ang password.", "Ang password kinahanglan labing menos 8 ka character."],
  "Passwords don't match.": ["Hindi magkatugma ang mga password.", "Dili parehas ang mga password."],
  "Personal Information": ["Personal na Impormasyon", "Personal nga Impormasyon"],
  "Photo & Purpose": ["Larawan at Layunin", "Litrato ug Katuyoan"],
  "Please agree to the Privacy Policy and Terms to continue.": ["Pumayag muna sa Privacy Policy at Terms para magpatuloy.", "Pag-uyon una sa Privacy Policy ug Terms aron makapadayon."],
  "Please enter your department, position, and upload your proof of employment.": ["Ilagay ang iyong departamento at posisyon, at i-upload ang patunay ng iyong trabaho.", "Isulod ang imong departamento ug posisyon, ug i-upload ang pamatuod sa imong trabaho."],
  "Please enter your public market name and stall number.": ["Ilagay ang pangalan ng iyong pampublikong merkado at numero ng puwesto.", "Isulod ang ngalan sa imong publikong merkado ug numero sa puwesto."],
  "Please enter your username and password.": ["Ilagay ang iyong username at password.", "Isulod ang imong username ug password."],
  "Please fill in every field.": ["Punan ang lahat ng field.", "Pun-a ang tanang field."],
  "Please select a valid municipality.": ["Pumili ng tamang munisipyo.", "Pagpili og saktong munisipyo."],
  "Please select at least one fish species that you sell.": ["Pumili ng kahit isang uri ng isdang ibinebenta mo.", "Pagpili bisan usa ka klase sa isda nga imong gibaligya."],
  "Please tell us why you are registering (at least 15 characters).": ["Sabihin kung bakit ka nagrerehistro (hindi bababa sa 15 character).", "Isulti kung nganong nagparehistro ka (labing menos 15 ka character)."],
  "Please upload a clear photo of your face.": ["Mag-upload ng malinaw na larawan ng iyong mukha.", "Pag-upload og klaro nga litrato sa imong nawong."],
  "Please upload a photo of your market stall.": ["Mag-upload ng larawan ng iyong puwesto sa merkado.", "Pag-upload og litrato sa imong puwesto sa merkado."],
  "Prefer not to say": ["Ayaw kong sabihin", "Dili ko gusto isulti"],
  "Provide your official employment details. Your account stays pending until an Administrator has reviewed your credentials.": ["Ilagay ang opisyal na detalye ng iyong trabaho. Mananatiling pending ang account hanggang masuri ng Administrator.", "Isulod ang opisyal nga detalye sa imong trabaho. Magpabilin nga pending ang account hangtod masusi sa Administrator."],
  "Public Market Name": ["Pangalan ng Pampublikong Merkado", "Ngalan sa Publikong Merkado"],
  "Re-enter your password": ["Ilagay muli ang iyong password", "Isulod pag-usab ang imong password"],
  "Registering lets you access AquaTimbang as a Fish Vendor or LGU Officer. New accounts are monitored and reviewed by an Administrator before they're activated.": ["Sa pagrehistro, magagamit mo ang AquaTimbang bilang Tindero ng Isda o LGU Officer. Sinusuri ng Administrator ang mga bagong account bago i-activate.", "Pinaagi sa pagparehistro, magamit nimo ang AquaTimbang isip Tindero sa Isda o LGU Officer. Gisusi sa Administrator ang bag-ong mga account sa dili pa ma-activate."],
  "Registration submitted": ["Naipadala ang rehistro", "Napadala ang rehistro"],
  "Remove this file": ["Alisin ang file na ito", "Kuhaa kini nga file"],
  "Reviewed by an Administrator": ["Sinusuri ng Administrator", "Gisusi sa Administrator"],
  "Select": ["Pumili", "Pagpili"],
  "Select your market": ["Piliin ang iyong merkado", "Pilia ang imong merkado"],
  "Select your role and fill in your details below.": ["Piliin ang iyong papel at punan ang iyong detalye sa ibaba.", "Pilia ang imong papel ug pun-a ang imong detalye sa ubos."],
  "Selected role is unavailable. Please refresh the page.": ["Hindi available ang napiling papel. I-refresh ang pahina.", "Dili available ang napili nga papel. I-refresh ang panid."],
  "Sex": ["Kasarian", "Sekso"],
  "Sign in to your account": ["Mag-sign in sa iyong account", "Mag-sign in sa imong account"],
  "Stall Number": ["Numero ng Puwesto", "Numero sa Puwesto"],
  "Tell us where you sell and show your stall so a reviewer can confirm you are a fish vendor.": ["Sabihin kung saan ka nagbebenta at ipakita ang iyong puwesto para makumpirma ng tagasuri na tindero ka ng isda.", "Isulti kung asa ka nagbaligya ug ipakita ang imong puwesto aron makumpirma sa tigsusi nga tindero ka sa isda."],
  "The server did not return an authentication token.": ["Walang ibinalik na authentication token ang server.", "Walay gibalik nga authentication token ang server."],
  "The server did not return user information.": ["Walang ibinalik na impormasyon ng user ang server.", "Walay gibalik nga impormasyon sa user ang server."],
  "Track your own activity once approved": ["Masusubaybayan mo ang iyong aktibidad kapag naaprubahan", "Masubay nimo ang imong kalihokan kung maaprobahan na"],
  "Unable to connect to the AquaTimbang server.": ["Hindi makakonekta sa AquaTimbang server.", "Dili makakonek sa AquaTimbang server."],
  "Unable to connect to the server. Please try again.": ["Hindi makakonekta sa server. Subukan muli.", "Dili makakonek sa server. Sulayi pag-usab."],
  "Unable to load registration options. Please check your connection.": ["Hindi makuha ang mga pagpipilian sa rehistro. Suriin ang iyong koneksyon.", "Dili makuha ang mga kapilian sa rehistro. Susiha ang imong koneksyon."],
  "Username": ["Username", "Username"],
  "Vendor Permit Number": ["Numero ng Vendor Permit", "Numero sa Vendor Permit"],
  "View": ["Tingnan", "Tan-awa"],
  "Why are you registering?": ["Bakit ka nagrerehistro?", "Nganong nagparehistro ka?"],
  "Work Email": ["Email sa Trabaho", "Email sa Trabaho"],
  "You are registering as a": ["Nagrerehistro ka bilang", "Nagparehistro ka isip"],
  "e.g. Agriculture Office": ["hal. Agriculture Office", "pananglitan Agriculture Office"],
  "e.g. Fisheries Officer": ["hal. Fisheries Officer", "pananglitan Fisheries Officer"],
  "e.g. I sell bangus and tilapia at Carbon Market and want to check the official prices before selling.": ["hal. Nagbebenta ako ng bangus at tilapia sa Carbon Market at gusto kong makita ang opisyal na presyo bago magbenta.", "pananglitan Nagbaligya ko og bangus ug tilapia sa Carbon Market ug gusto ko makita ang opisyal nga presyo sa dili pa mobaligya."],
  "or": ["o", "o"],
  "← Back to Home": ["← Bumalik sa Home", "← Balik sa Home"],
  "Click to upload a file": ["I-click para mag-upload ng file", "I-click aron mag-upload og file"],
  "Click to choose a different file": ["I-click para pumili ng ibang file", "I-click aron mopili og laing file"],
  "Your Photo": ["Iyong Larawan", "Imong Litrato"],
  "A clear, front-facing photo of your face, like an ID picture (no sunglasses or caps) · JPG or PNG": ["Malinaw na larawan ng iyong mukha na nakaharap, gaya ng ID picture (walang sunglasses o sumbrero) · JPG o PNG", "Klaro nga litrato sa imong nawong nga nag-atubang, sama sa ID picture (walay sunglasses o kalo) · JPG o PNG"],
  "Take a photo of your face": ["Kunan ng larawan ang iyong mukha", "Kuhaa og litrato ang imong nawong"],
  "Vendor Permit or Market Certification": ["Vendor Permit o Sertipikasyon ng Merkado", "Vendor Permit o Sertipikasyon sa Merkado"],
  "Any one: Mayor's or business permit, stall lease or certificate from the Market Administrator, or a barangay certification that you sell fish · PDF, JPG or PNG · up to 10 MB": ["Alinman: Mayor's o business permit, kontrata ng puwesto o sertipiko mula sa Market Administrator, o barangay certification na nagbebenta ka ng isda · PDF, JPG o PNG · hanggang 10 MB", "Bisan usa: Mayor's o business permit, kontrata sa puwesto o sertipiko gikan sa Market Administrator, o barangay certification nga nagbaligya ka og isda · PDF, JPG o PNG · hangtod 10 MB"],
  "Photo of Your Market Stall": ["Larawan ng Iyong Puwesto", "Litrato sa Imong Puwesto"],
  "Show your stall with fish on display and the stall number or market sign visible · JPG or PNG": ["Ipakita ang puwesto na may nakadispley na isda at nakikita ang numero o karatula ng merkado · JPG o PNG", "Ipakita ang puwesto nga adunay isda nga gidisplay ug makita ang numero o karatula sa merkado · JPG o PNG"],
  "Take a photo of your stall": ["Kunan ng larawan ang iyong puwesto", "Kuhaa og litrato ang imong puwesto"],
  "Proof of Employment or Authorization": ["Patunay ng Trabaho o Awtorisasyon", "Pamatuod sa Trabaho o Awtorisasyon"],
  "Thanks, {name}! Your Fish Vendor account is pending approval from an LGU Officer of your municipality. You'll be able to log in once it's reviewed and approved.": ["Salamat, {name}! Naghihintay ng pag-apruba ng LGU Officer ng iyong munisipyo ang iyong account bilang Tindero ng Isda. Makakapag-log in ka kapag nasuri at naaprubahan na ito.", "Salamat, {name}! Naghulat sa pag-aprobar sa LGU Officer sa imong munisipyo ang imong account isip Tindero sa Isda. Makalog-in ka kung masusi ug maaprobahan na kini."],
  "Thanks, {name}! Your LGU Officer account is pending approval from an Administrator. You'll be able to log in once it's reviewed and approved.": ["Salamat, {name}! Naghihintay ng pag-apruba ng Administrator ang iyong account bilang LGU Officer. Makakapag-log in ka kapag nasuri at naaprubahan na ito.", "Salamat, {name}! Naghulat sa pag-aprobar sa Administrator ang imong account isip LGU Officer. Makalog-in ka kung masusi ug maaprobahan na kini."],
  "Any one: Certificate of Employment, appointment or office order, or an authorization letter signed by your department head on official letterhead · PDF preferred (JPG or PNG accepted) · up to 10 MB": ["Alinman: Certificate of Employment, appointment o office order, o authorization letter na pinirmahan ng pinuno ng departamento sa opisyal na letterhead · Mas mainam ang PDF (tinatanggap ang JPG o PNG) · hanggang 10 MB", "Bisan usa: Certificate of Employment, appointment o office order, o authorization letter nga gipirmahan sa hepe sa departamento sa opisyal nga letterhead · Mas maayo ang PDF (dawaton ang JPG o PNG) · hangtod 10 MB"],
  "🐟 Fish Vendor": ["🐟 Tindero ng Isda", "🐟 Tindero sa Isda"],
  "✔ LGU Officer": ["✔ LGU Officer", "✔ LGU Officer"],
  "Forgot password?": ["Nakalimutan ang password?", "Nakalimtan ang password?"],
  "Sign In": ["Mag-sign In", "Mag-sign In"],
  "Register instead": ["Magrehistro na lang", "Magparehistro na lang"],
  "The LGU officer reads this before approving your account.": ["Binabasa ito ng LGU officer bago aprubahan ang iyong account.", "Basahon kini sa LGU officer sa dili pa aprobahan ang imong account."],
  "Already have an account?": ["May account ka na?", "Naa na kay account?"],
  "Prices validated by LGU officers": ["Mga presyong sinuri ng LGU officer", "Mga presyo nga gisusi sa LGU officer"],
  "Instant fair price computation": ["Mabilis na pagkuwenta ng patas na presyo", "Paspas nga pagkuwenta sa patas nga presyo"],
  "Short-term price forecasting": ["Panandaliang pagtataya ng presyo", "Mubong tagna sa presyo"],
  "Notifications older than {n} days are cleared automatically.": ["Awtomatikong nabubura ang mga notipikasyong mahigit {n} araw na.", "Awtomatikong mapapas ang mga pahibalo nga sobra na sa {n} ka adlaw."],
  "Take a photo of your permit": ["Kunan ng larawan ang iyong permit", "Kuhaa og litrato ang imong permit"],
  "Take a photo of your document": ["Kunan ng larawan ang iyong dokumento", "Kuhaa og litrato ang imong dokumento"],
  "Fill in what you can. You can register even if some details are missing; an Administrator will check them and may ask you for the rest before approving.": ["Punan ang kaya mo. Maaari kang magrehistro kahit may kulang; susuriin ito ng Administrator at maaaring hingin ang iba bago aprubahan.", "Pun-a ang imong mahimo. Makaparehistro ka bisan kulang pa; susihon kini sa Administrator ug mahimong pangayoon ang uban sa dili pa aprobahan."],
  "Give at least an email address or a contact number, so you can be reached about your account.": ["Maglagay ng kahit email o numero ng telepono para ma-contact ka tungkol sa iyong account.", "Ibutang bisan email o numero sa telepono aron makontak ka bahin sa imong account."],
  "Give at least one: an email address or a contact number.": ["Maglagay ng kahit isa: email o numero ng telepono.", "Ibutang bisan usa: email o numero sa telepono."],
  "✓ We can reach you about your account.": ["✓ Maaabot ka namin tungkol sa iyong account.", "✓ Makontak ka namo bahin sa imong account."],
  "Registration confirmed": ["Kumpirmado ang pagpaparehistro", "Kumpirmado ang pagparehistro"],
  "Thank you, {name}! Your registration was received successfully.": ["Salamat, {name}! Matagumpay na natanggap ang iyong pagpaparehistro.", "Salamat, {name}! Malampuson nga nadawat ang imong pagparehistro."],
  "Registration received": ["Natanggap ang pagpaparehistro", "Nadawat ang pagparehistro"],
  "Your details and documents were saved.": ["Na-save ang iyong mga detalye at dokumento.", "Na-save ang imong mga detalye ug dokumento."],
  "Waiting for approval": ["Naghihintay ng pag-apruba", "Naghulat sa pag-aprobar"],
  "An LGU Officer of your municipality will review your details and documents.": ["Susuriin ng isang LGU Officer ng iyong munisipyo ang iyong mga detalye at dokumento.", "Susihon sa usa ka LGU Officer sa imong munisipyo ang imong mga detalye ug dokumento."],
  "An Administrator will review your details and documents.": ["Susuriin ng isang Administrator ang iyong mga detalye at dokumento.", "Susihon sa usa ka Administrator ang imong mga detalye ug dokumento."],
  "Log in once approved": ["Mag-log in kapag naaprubahan na", "Mag-log in kung naaprobahan na"],
  "Use your username {username} and the password you created.": ["Gamitin ang iyong username na {username} at ang password na ginawa mo.", "Gamita ang imong username nga {username} ug ang password nga imong gihimo."],
  "We will contact you at {contact} if anything is missing.": ["Kokontakin ka namin sa {contact} kung may kulang.", "Kontakon ka namo sa {contact} kung naay kulang."],
  "Reason for this price": ["Dahilan ng presyong ito", "Rason niini nga presyo"],
  "Choose a reason": ["Pumili ng dahilan", "Pilia ang rason"],
  "Explain your reason": ["Ipaliwanag ang iyong dahilan", "Ipasabot ang imong rason"],
  "Choose the reason for your suggested price.": ["Pumili ng dahilan ng iminumungkahi mong presyo.", "Pilia ang rason sa imong gisugyot nga presyo."],
  "Explain your reason in a few words (at least 10 characters).": ["Ipaliwanag ang dahilan sa ilang salita (hindi bababa sa 10 titik).", "Ipasabot ang rason sa pipila ka pulong (labing menos 10 ka letra)."],
  "You can write in English, Filipino, or Cebuano.": ["Maaari kang sumulat sa English, Filipino, o Cebuano.", "Pwede ka mosulat sa English, Filipino, o Cebuano."],
  "Your reason is grouped with other vendors' reasons.": ["Isinasama ang iyong dahilan sa mga dahilan ng ibang tindero.", "Iapil ang imong rason sa mga rason sa ubang mamaligya."],
  "Think the price doesn't match what you're seeing at the market? Suggest a price and tell us why. When most vendors give the same reason, their prices are used for the next published price.": ["Hindi tugma ang presyo sa nakikita mo sa merkado? Magmungkahi ng presyo at sabihin kung bakit. Kapag pareho ang dahilan ng karamihan ng tindero, ginagamit ang kanilang presyo sa susunod na ilalabas na presyo.", "Dili tukma ang presyo sa imong nakita sa merkado? Pagsugyot og presyo ug isulti ngano. Kung parehas ang rason sa kadaghanan sa mamaligya, gamiton ang ilang presyo sa sunod nga ipagawas nga presyo."],
  "How it is used: the system groups the reasons of all vendors. When enough vendors suggest (set by the Administrator) and most of them give the same reason, their median price moves the next price published by the LGU, together with the price history.": ["Paano ito ginagamit: pinapangkat ng sistema ang mga dahilan ng lahat ng tindero. Kapag sapat ang bilang ng tinderong nagmungkahi (itinakda ng Administrator) at karamihan ay pareho ang dahilan, ang kanilang median na presyo ay isinasama sa susunod na presyong ilalabas ng LGU, kasama ang kasaysayan ng presyo.", "Unsaon kini paggamit: grupohon sa sistema ang mga rason sa tanang mamaligya. Kung igo ang gidaghanon sa mamaligya nga nagsugyot (gitakda sa Administrator) ug kadaghanan parehas og rason, ang ilang median nga presyo iapil sa sunod nga presyo nga ipagawas sa LGU, uban sa kasaysayan sa presyo."],
  "Suggested price submitted. It is combined with other vendors' suggestions and the price history.": ["Naipadala ang iminungkahing presyo. Isinasama ito sa mungkahi ng ibang tindero at sa kasaysayan ng presyo.", "Napadala ang gisugyot nga presyo. Iapil kini sa sugyot sa ubang mamaligya ug sa kasaysayan sa presyo."],
  "Higher fuel (diesel) price": ["Mas mahal na krudo (diesel)", "Mas mahal nga krudo (diesel)"],
  "Bad weather, fewer boats went out": ["Masamang panahon, kaunting bangka ang pumalaot", "Daotang panahon, gamay ra ang bangka nga milawod"],
  "Low catch or fewer fish arriving": ["Kaunti ang huli o dumarating na isda", "Gamay ang kuha o moabot nga isda"],
  "More buyers (holiday, fiesta, weekend)": ["Mas maraming mamimili (holiday, pista, weekend)", "Daghan og mamalit (holiday, pista, weekend)"],
  "Higher transport or ice cost": ["Mas mahal na pamasahe o yelo", "Mas mahal nga plete o yelo"],
  "Closed fishing season": ["Sarado ang panahon ng pangingisda", "Sirado ang panahon sa pangisda"],
  "Size or quality of the fish": ["Laki o kalidad ng isda", "Gidak-on o kalidad sa isda"],
  "Too much supply, fish not selling": ["Sobrang dami ng isda, hindi mabenta", "Sobra ka daghan ang isda, dili mahalin"],
  "Other reason": ["Ibang dahilan", "Laing rason"],
  "No email? You can still register. If you forget your password, ask your LGU Officer to reset it.": ["Walang email? Maaari ka pa ring magrehistro. Kung makalimutan mo ang password, magpa-reset sa iyong LGU Officer.", "Walay email? Makaparehistro gihapon ka. Kung makalimtan nimo ang password, pa-reset sa imong LGU Officer."],
  "All fields here are optional.": ["Opsyonal ang lahat ng field dito.", "Opsyonal ang tanang field dinhi."],
  // ---- Settings (bottom of the side menu), login, profile save bar
  "Settings": ["Mga Setting", "Mga Setting"],
  "Make the screen easier to read. Saved on this device.": ["Gawing mas madaling basahin ang screen. Naka-save sa device na ito.", "Himoang mas sayon basahon ang screen. Naka-save niining device."],
  "Dark theme": ["Madilim na tema", "Ngitngit nga tema"],
  "Dark background with light text.": ["Madilim na background at maliwanag na sulat.", "Ngitngit nga background ug hayag nga sulat."],
  "Text size": ["Laki ng sulat", "Gidak-on sa sulat"],
  "Makes words and buttons bigger.": ["Pinalalaki ang mga salita at button.", "Padakoon ang mga pulong ug button."],
  "Normal": ["Karaniwan", "Normal"],
  "Large": ["Malaki", "Dako"],
  "Extra large": ["Napakalaki", "Dako kaayo"],
  "High contrast": ["Mataas na contrast", "Taas nga contrast"],
  "Darker text and lines.": ["Mas maitim na sulat at linya.", "Mas itom nga sulat ug linya."],
  "Reset to default": ["Ibalik sa dati", "Ibalik sa default"],
  "Remember me for 7 days": ["Tandaan ako nang 7 araw", "Hinumdomi ko sulod sa 7 ka adlaw"],
  "You have unsaved changes.": ["May mga pagbabago kang hindi pa naka-save.", "Naa kay mga kausaban nga wala pa ma-save."],
  "Undo changes": ["Bawiin ang mga pagbabago", "Bawion ang mga kausaban"],
  "No changes to save": ["Walang pagbabagong ise-save", "Walay kausaban nga i-save"],
  "Complete your profile": ["Kumpletuhin ang iyong profile", "Kompletoha ang imong profile"],
  "Your profile is complete": ["Kumpleto na ang iyong profile", "Kompleto na ang imong profile"],
  "Still missing:": ["Kulang pa:", "Kulang pa:"],

};

// Translation of one phrase, or undefined when there is none.
// Same phrases looked up without regard to letter case ("PRICE DATE" = "Price date").
let caseless = null;
function caselessIndex() {
  if (!caseless) {
    caseless = new Map();
    for (const table of [LANDING_PHRASES, STAFF_PHRASES, PHRASES]) {
      for (const [key, value] of Object.entries(table)) caseless.set(key.toLowerCase(), value);
    }
  }
  return caseless;
}

export function lookupPhrase(language, text) {
  const index = language === "fil" ? 0 : language === "ceb" ? 1 : -1;
  if (index < 0) return undefined;
  const exact = PHRASES[text]?.[index] ?? STAFF_PHRASES[text]?.[index] ?? LANDING_PHRASES[text]?.[index];
  if (exact !== undefined) return exact;
  const found = caselessIndex().get(text.toLowerCase())?.[index];
  // Keep capitals when the English was written in capitals.
  return found !== undefined && text === text.toUpperCase() ? found.toUpperCase() : found;
}

export function translate(language, text, vars = {}) {
  const template = lookupPhrase(language, text) ?? text;
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

// Language chosen on this device, remembered between visits.
export function useLanguageSetting() {
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return LANGUAGES.some((l) => l.code === saved) ? saved : "en";
    } catch {
      return "en";
    }
  });
  const setLanguage = (code) => {
    setLanguageState(code);
    try { localStorage.setItem(STORAGE_KEY, code); } catch { /* storage unavailable */ }
  };
  return [language, setLanguage];
}

export const LanguageContext = createContext("en");
// { language, setLanguage } where a page lets the user change the language
// (login and register); null elsewhere.
export const LanguageSetterContext = createContext(null);

// Returns t(text, vars) for the current language.
export function useT() {
  const language = useContext(LanguageContext);
  return (text, vars) => translate(language, text, vars);
}
