// patch-category-from-name: the words Chinese suppliers really use for car parts (short forms, trade names) -> the part in Leap's parts list.
// Each line: 'words, words, ...' -> the English part name(s) of Leap's master parts catalog (Leap_Parts_Catalog.xlsx, "Sub Category (English)").
// Two parts for one word = the supplier chooses ("Please check"). A part name that Leap's list doesn't have is shown to the admins
// (Products › Category words: "part not in Leap yet") and is not used.
// The longest word found in the item name wins, together with the parts' own English and Chinese names in Leap's list.
// Position words (左 右 前 后, L R) are not part words: they set the product's position (positionFromName below).

const WORDS = `
前保险杠,前杠,前保,前保险杠本体,前杠本体,前保险杠总成,前杠总成,前保险杠皮,前杠皮,前保险杠面罩 => Bumper Cover
后保险杠,后杠,后保,后保险杠本体,后杠本体,后保险杠总成,后杠总成,后保险杠皮,后杠皮,保险杠本体,保险杠皮,保险杠面罩,保杠 => Bumper Cover
前保险杠下体,后保险杠下体,保险杠下体,前杠下体,后杠下体,前保险杠下护板,后保险杠下护板,下护板 中,前杠下护板,后杠下护板,下扰流板,前唇,后唇 => Bumper Lip
保险杠护板,前保险杠护板,后保险杠护板,杠护板 => Bumper Lip
前杠支架,后杠支架,前保支架,后保支架,杠支架,保险杠托架,保杠支架,保险杠侧支架,保险杠导轨,杠导轨 => Bumper Bracket
防撞梁,前防撞梁,后防撞梁,保险杠骨架,杠骨架,保险杠加强梁 => Bumper Reinforcement Beam
吸能块,缓冲泡沫,保险杠泡沫,防撞泡沫 => Bumper Energy Absorber
前保下格栅,前保下格珊,下格栅,下格珊,下网,下中网,保险杠格栅 => Bumper Lower Grille
保险杠饰条,前保饰条,后保饰条,前杠饰条,后杠饰条,前保险杠饰条,后保险杠饰条,后保险杠中部饰条,保险杠亮条,杠亮条,保险杠装饰条 => Chrome Trim Set
保险杠卡扣,杠卡扣 => Bumper Clip Set
拖车盖,拖车钩盖,拖钩盖,拖车盖板 => Tow Hook Cover
拖车钩 => Tow Hook
牌照架,牌照板,前牌照框,后牌照框,牌照框,车牌架,车牌框 => License Plate Bracket
中网,前中网,进气格栅,格栅总成,格栅 => Radiator Grille
水箱框架,水箱支架,水箱框,散热器框架 => Radiator Support
中网标,前标,车标 前,前车标 => Grille Emblem
后标,尾标,后车标,后备箱标,尾门标 => Trunk Emblem
字标,标牌,车型标,排量标,英文标,字母标 => Model Name Badge
大灯,前大灯,前照灯,大灯总成,前大灯总成,LED大灯,氙气大灯,卤素大灯,前灯 => Headlamp Assembly
大灯罩,灯罩 大灯,大灯面罩,大灯灯壳 => Headlamp Lens Cover
雾灯,前雾灯,雾灯总成 => Fog Lamp Assembly
雾灯框,雾灯罩,雾灯饰框,雾灯饰盖,雾灯盖 => Bumper Lower Grille
日行灯,日间行车灯,日间灯,DRL => Daytime Running Light
日行灯饰条,日行灯框,日行灯饰盖,日行灯罩,日行灯下饰条 => Daytime Running Light
尾灯,后尾灯,尾灯总成,外尾灯,内尾灯,后组合灯,组合尾灯,尾门灯,贯穿尾灯,贯穿灯 => Tail Lamp Assembly
后雾灯 => Tail Fog Lamp
倒车灯 => Reverse Lamp
高位刹车灯,高位制动灯,第三刹车灯 => High-Mount Brake Lamp
反射器,后反射器,反光片,反光板,后杠反光 => Side Marker Lamp
牌照灯,车牌灯 => License Plate Lamp
转向灯,侧转向灯,叶子板灯,翼子板灯 => Side Signal Lamp
角灯,转角灯 => Corner Signal Lamp
后视镜灯,倒车镜灯,镜灯 => Mirror Signal Lamp
阅读灯,室内灯,顶灯 => Map Reading Lamp
氛围灯 => Ambient Light Strip
后视镜,外后视镜,倒车镜,反光镜,后视镜总成,倒车镜总成 => Side Mirror Assembly
后视镜片,倒车镜片,镜片 => Side Mirror Glass
后视镜壳,倒车镜壳,后视镜盖,倒车镜盖,镜壳 => Side Mirror Cover
内后视镜,室内后视镜,车内后视镜 => Interior Rearview Mirror
机盖,发动机盖,前机盖,引擎盖,前盖板 => Hood
机盖铰链,发动机盖铰链,引擎盖铰链 => Hood Hinge
机盖锁,发动机盖锁,引擎盖锁 => Hood Latch
机盖拉线,发动机盖拉线,引擎盖拉线 => Hood Release Cable
机盖撑杆,发动机盖撑杆,机盖支撑杆,引擎盖撑杆 => Hood Gas Strut
机盖隔音棉,发动机盖隔音棉,引擎盖隔音棉 => Hood Insulation Pad
叶子板,前叶子板,翼子板,前翼子板 => Fender
后叶子板,后翼子板 => Quarter Panel
叶子板内衬,轮罩,内衬 轮,挡泥皮,轮罩衬板,叶子板衬 => Fender Liner
轮眉,轮眉饰板,轮弧,轮眉饰条 => Wheel Arch Trim
挡泥板 => Mud Flap
侧裙,侧裙板,裙边,车门裙板,门槛裙边 => Rocker Panel
前门,后门,前车门,后车门,车门,门总成,车门总成 => Door Assembly
门壳,车门壳,门壳 素材,车门外壳,门皮 => Door Shell
门把手,车门把手 => Exterior Door Handle,Interior Door Handle
外把手,外拉手,门外把手,门外拉手 => Exterior Door Handle
内把手,内拉手,门内把手,门内拉手 => Interior Door Handle
门锁,门锁块,门锁总成 => Door Latch
门锁电机,门锁执行器 => Door Lock Actuator
门锁芯,锁芯 => Door Lock Cylinder
门铰链,车门铰链 => Door Hinge
门限位器,车门限位器,限位器 => Door Check Strap
门饰条,车门饰条,门下饰条,门外饰条 => Door Side Molding
门饰板,门内饰板,车门内饰板,门板 => Interior Door Panel
门扶手,车门扶手 => Door Armrest
门密封条,车门密封条,门胶条,车门胶条 => Door Weatherstrip Seal
后背门密封条,尾门密封条,后备箱密封条,行李箱密封条 => Trunk Weatherstrip Seal
门槛饰板,迎宾踏板,门槛条 => Door Sill Plate
窗饰条,车窗亮条,窗框饰条,车窗饰条,外水切,内水切,水切 => Window Belt Molding
A柱饰板,A柱亮条,B柱饰板,B柱亮条,C柱饰板,C柱亮条,立柱饰板,A柱,B柱,C柱 => Pillar Trim
升降器,玻璃升降器,车窗升降器 => Window Regulator
升降器电机,玻璃升降电机,车窗电机 => Window Regulator Motor
升降器开关,玻璃升降开关,玻璃升降器开关,车窗开关,门窗开关 => Power Window Switch
前挡风玻璃,前挡玻璃,前风挡,前挡 => Windshield Glass
后挡风玻璃,后挡玻璃,后风挡,后挡 => Back Glass
门玻璃,车门玻璃,侧窗玻璃 => Door Window Glass
三角窗,三角玻璃 => Quarter Window Glass
后备箱盖,行李箱盖,后盖,尾箱盖 => Trunk Lid
尾门,后尾门,背门,后背门,尾门总成 => Tailgate
尾门撑杆,后背门撑杆,背门撑杆,尾门支撑杆 => Tailgate Gas Strut
后备箱撑杆,行李箱撑杆 => Trunk Gas Strut
尾门锁,后备箱锁,行李箱锁 => Trunk Latch
尾翼,扰流板,后扰流板,尾门扰流板 => Trunk Lid Spoiler
后备箱垫,行李箱垫,尾箱垫 => Trunk Floor Mat
遮物帘,后备箱隔板 => Cargo Cover
行李架,车顶行李架 => Roof Rail
天窗,天窗总成 => Sunroof Assembly
油箱盖,加油口盖,油箱盖板,加油小门 => Fuel Filler Door
充电口盖,充电盖 => Charging Port Door
雨刮,雨刷,雨刮片,雨刷片,雨刮器 => Wiper Blade
雨刮臂,雨刷臂 => Wiper Arm
后雨刮臂,后雨刷臂 => Tailgate Wiper Arm
雨刮电机,雨刷电机 => Wiper Motor
后雨刮电机,后雨刷电机 => Tailgate Wiper Motor
雨刮连杆,雨刷连杆 => Wiper Linkage
导流板,前挡下饰板,雨刮盖板,通风盖板,流水槽 => Cowl Panel
底护板,发动机下护板,发动机底护板 => Engine Under Shield
水箱,散热器,散热网,水箱总成 => Radiator
冷凝器,空调冷凝器 => A/C Condenser
电子扇,散热风扇,风扇总成 => Radiator Cooling Fan
中冷器,中冷 => Intercooler
中冷管,中冷器管 => Intercooler Hose
副水壶,膨胀水壶,膨胀水箱 => Coolant Expansion Tank
水泵 => Water Pump
节温器 => Thermostat
压缩机,空调压缩机 => A/C Compressor
鼓风机,鼓风机电机 => Blower Motor
蒸发器,蒸发箱 => A/C Evaporator
暖风水箱 => Heater Core
空调面板,空调控制面板 => HVAC Control Panel
出风口,空调出风口 => Dashboard Air Vent
空滤,空气格,空气滤芯,空气滤清器 => Air Filter
空调滤,空调格,空调滤芯 => Cabin Air Filter
机滤,机油格,机油滤芯 => Engine Oil Filter
汽滤,汽油格,汽油滤芯 => Fuel Filter
柴滤,柴油格 => Diesel Fuel Filter
引气管,进气管,进气软管,空滤管 => Air Intake Hose
节气门,电子节气门 => Throttle Body
增压器,涡轮,涡轮增压器 => Turbocharger
喷油嘴,喷油器 => Fuel Injector
油泵,汽油泵,燃油泵 => Fuel Pump Module
油箱 => Fuel Tank
三元催化,三元催化器 => Catalytic Converter
消音器,排气管 => Muffler
氧传感器 => Upstream Oxygen Sensor,Downstream Oxygen Sensor
点火线圈,高压包 => Ignition Coil
火花塞 => Spark Plug
起动机,马达 起动 => Starter Motor
发电机 => Alternator
电瓶,蓄电池 => Starter Battery
皮带,发动机皮带,外皮带 => Drive Belt
正时皮带 => Timing Belt
正时链条,正时链 => Timing Chain
张紧轮 => Drive Belt Tensioner
惰轮,惰速轮 => Idler Pulley
机脚胶,发动机脚胶,发动机支架,机脚 => Engine Mount
变速箱脚胶,变速箱支架 => Transmission Mount
气门室盖 => Valve Cover
油底壳 => Oil Pan
刹车片,刹车皮,前刹车片,后刹车片 => Brake Pad Set
刹车盘,碟盘,前刹车盘,后刹车盘 => Brake Disc
刹车鼓 => Brake Drum
刹车蹄,刹车蹄片 => Brake Shoe Set
刹车分泵,卡钳,刹车卡钳 => Brake Caliper
刹车总泵 => Brake Master Cylinder
刹车油管,刹车软管 => Brake Hose
手刹线 => Parking Brake Cable
ABS传感器,轮速传感器 => ABS Speed Sensor
减震器,减震,避震,避震器,前减震,后减震 => Shock Absorber
减震总成,避震总成 => Strut Assembly
减震顶胶,避震顶胶,顶胶 => Strut Mount
平面轴承 => Strut Mount Bearing
弹簧,减震弹簧 => Coil Spring
下摆臂,摆臂,下支臂 => Lower Control Arm
上摆臂,上支臂 => Upper Control Arm
摆臂胶套,下摆臂胶套 => Control Arm Bushing
球头,下球头 => Ball Joint
平衡杆,稳定杆 => Stabilizer Bar
平衡杆球头,平衡杆连杆,稳定杆连杆 => Stabilizer Bar Link
平衡杆胶套,稳定杆胶套 => Stabilizer Bar Bushing
副车架,托架 发动机 => Subframe
方向机,转向机 => Steering Rack
助力泵,转向助力泵 => Power Steering Pump
外球头,横拉杆球头,转向拉杆球头 => Outer Tie Rod
内球头,方向机拉杆,横拉杆 => Inner Tie Rod
方向盘 => Steering Wheel
游丝,气囊游丝,方向盘游丝 => Clock Spring
半轴,驱动轴总成,驱动轴,传动半轴 => CV Axle Shaft
传动轴 => Drive Shaft
球笼,外球笼,内球笼 => CV Joint
轮毂轴承,轴承 轮毂,前轮轴承,后轮轴承 => Wheel Bearing
轮毂单元,轮毂轴承单元 => Hub Bearing Assembly
羊角,转向节 => Steering Knuckle
轮毂,铝轮,轮圈,钢圈 => Alloy Wheel,Steel Wheel
轮毂盖,中心盖,轮毂标 => Wheel Center Cap
轮胎 => Passenger Tire,SUV Tire
胎压传感器 => TPMS Sensor
备胎 => Spare Tire
离合器片,离合片 => Clutch Disc
离合器压盘,压盘 => Clutch Pressure Plate
分离轴承 => Clutch Release Bearing
离合器三件套,离合器套装 => Clutch Kit
飞轮 => Flywheel
变速箱 => Automatic Transmission Assembly,Manual Transmission Assembly
换挡拉线,换挡拉索 => Gear Shift Cable
档把,换挡杆,挡杆 => Gear Shift Lever
气囊,主气囊,方向盘气囊 => Driver Airbag
副气囊,副驾气囊 => Passenger Airbag
侧气囊 => Side Airbag
气帘,侧气帘 => Curtain Airbag
气囊电脑,气囊模块,安全气囊电脑 => Airbag Control Module
碰撞传感器 => Crash Sensor
安全带,前安全带,后安全带 => Seat Belt
安全带锁扣,安全带插扣 => Seat Belt Buckle
发动机电脑,ECU => Engine Control Unit
车身电脑,BCM => Body Control Module
仪表,仪表总成,仪表盘 => Instrument Cluster
仪表台,仪表台总成 => Dashboard Assembly
手套箱,杂物箱 => Glove Box
中控台,副仪表台 => Center Console
扶手箱,中央扶手 => Console Armrest Lid
杯架 => Cup Holder
座椅 => Seat Assembly
头枕 => Headrest
遮阳板 => Sun Visor
顶棚,车顶内衬 => Headliner
拉手 车顶,车顶拉手 => Grab Handle
脚垫 => Rubber Mat Set,Carpet Mat Set
喇叭 => Horn
导航,中控屏,大屏,显示屏 => Touchscreen Display
倒车影像,倒车摄像头,后视摄像头 => Backup Camera
全景摄像头,环视摄像头 => Surround View Camera
雷达,倒车雷达,雷达探头,泊车雷达 => Parking Sensor
ACC雷达,毫米波雷达,自适应巡航雷达 => Adaptive Cruise Radar
钥匙,遥控钥匙,智能钥匙 => Key Fob
组合开关,转向灯开关 => Combination Switch
大灯开关 => Headlight Switch
玻璃水壶,喷水壶,洗涤壶 => Washer Fluid Reservoir
喷水电机,喷水泵,洗涤泵 => Washer Pump
喷水嘴,洗涤喷嘴 => Washer Nozzle
大灯清洗喷嘴,大灯喷水嘴 => Headlamp Washer Nozzle
卡扣,内饰卡扣 => Body Clip Kit
密封条 => Door Weatherstrip Seal
驱动电机 => Electric Drive Motor
车载充电机 => Onboard Charger
动力电池,电池包 => High-Voltage Battery Pack
整车控制器,VCU => Vehicle Control Unit
挡泥胶,挡泥胶皮,挡泥皮 => Mud Flap
机舱装饰罩,发动机装饰罩,发动机装饰盖,发动机罩盖,装饰罩 发动机 => Engine Cover
玻璃外压条,外压条,玻璃内压条,内压条,车窗压条 => Window Belt Molding
玻璃密封条,玻璃胶条,玻璃导槽,导槽 => Window Seal Strip,Glass Run Channel
铝合金圈,铝合金轮毂,铝圈,轮辋 => Alloy Wheel
前顶灯,室内顶灯,后顶灯 => Interior Dome Lamp
后摄像头 => Backup Camera
弯灯,后弯灯,前弯灯 => Corner Signal Lamp
星环灯 => Daytime Running Light
机盖隔热棉,发动机盖隔热棉,引擎盖隔热棉,机盖隔音垫 => Hood Insulation Pad
顶盖,顶盖外板,车顶外板 => Roof Panel
四角窗玻璃,角窗玻璃,三角窗玻璃 => Quarter Window Glass
门亮条,车门亮条 => Door Side Molding
后背门锁,尾门锁机,后背门锁机 => Trunk Latch
充电口,充电口总成,充电座 => AC Charging Port,DC Charging Port
储物盒,行李箱储物盒 => Trunk Organizer
`;

const norm = (s) => String(s || '').toLowerCase().replace(/[\s\-_/\\.,:;'"，。、：；()（）[\]【】]+/g, '');

/** [{ key (normalised words), parts: [English part names] }] */
const ENTRIES = WORDS.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).map((l) => {
  const [left, right] = l.split('=>').map((x) => x.trim());
  const parts = right.split(',').map((x) => x.trim()).filter(Boolean);
  return left.split(',').map((w) => w.trim()).filter((w) => w && !/\s/.test(w)).map((w) => ({ key: norm(w), parts }));
}).flat().filter((e) => e.key.length >= 2);

// patch-side-words: the side is read by productFlow/sideWords.js (one reader for the position and the name): LH / RH too, a number next to
// L / R is not a side (1.5L, R18), 左后视镜 is a left mirror (not rear), and a pair or "either side" (L+R, L/R, 左右…) has no one side.
// 上 / 下 at the start or after a side word = Upper / Lower when the name says nothing about front or rear.
/** "后杠支架 左" -> "Rear-Left", "安全带 右前" -> "Front-Right", "LED大灯 L" -> "Left". Only what the name says; null when it says nothing. */
function positionFromName(name) {
  const s = String(name || '');
  const { readSides } = require('../productFlow/sideWords');
  const side = readSides(s);
  const lr = side.kind === 'left' ? 'Left' : side.kind === 'right' ? 'Right' : null;
  let fr = side.corner;
  if (!fr) {
    const front = /^前|前(保|杠|大灯|雾灯|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|中网)|[\s(（]前([\s)）]|$)/.test(s);
    const rear = /^后(?!视镜)|后(保|杠|尾|门|叶子板|翼子板|挡|刹车|减震|避震|标|牌照|拖车|雾灯)|[\s(（]后([\s)）]|$)/.test(s.replace(/后视镜|倒车镜/g, ''));
    fr = front && !rear ? 'Front' : rear && !front ? 'Rear' : null;
  }
  if (!fr) {
    const up = /(^|[\s左右前后(（])上(?![海])/.test(s); const down = /(^|[\s左右前后(（])下(?![载单])/.test(s);
    fr = up && !down ? 'Upper' : down && !up ? 'Lower' : null;
  }
  if (fr && lr) return `${fr}-${lr}`;
  return fr || lr || null;
}

/** the words a supplier's choice is learned for: the item name without position, colour, codes and notes: "日行灯饰条左 红" -> "日行灯饰条" */
function coreWords(name) {
  let s = String(name || '').normalize('NFKC');
  const first = s.split(/[\s,，;；/（(]+/).find((t) => /[\u4e00-\u9fff]/.test(t)) || s;
  s = first.replace(/^[\d\-.]+(?=[\u4e00-\u9fff])/, '')      // "213左前门" -> "左前门" ("ACC盖板" keeps its letters)
    .replace(/[左右]|(?<![A-Za-z])[LR](?![A-Za-z])/g, '')
    .replace(/(黑色?|白色?|红色?|银色?|灰色?|蓝色?|彩色|电镀|亮黑|哑光|磨砂|素材|带孔|不带孔)$/g, '')
    .replace(/[\s\-_.]+$/g, '');
  return norm(s).slice(0, 40);
}

// words that make a different part of the thing named before them: "大灯支架" is a bracket, not a headlamp; "后视镜调节开关" is a switch
const OTHER_PART = /(饰条|亮条|装饰条|饰板|装饰板|压条|支架|托架|开关|电机|马达|密封条|胶条|盖板|护板|隔热棉|隔音棉|内衬|加强梁|加强板|骨架|卡扣|螺丝|螺栓|三角块|线束|插头|拉线|拉索|铰链|导风板|饰盖|饰框|灯罩|底座|垫片|胶套|衬套)/;

module.exports = { ENTRIES, positionFromName, coreWords, norm, OTHER_PART };
