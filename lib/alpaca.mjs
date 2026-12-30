import {MAX_MATERIALS} from './rules.mjs';
// The original 24 stills stay in order. They are the public gallery and the
// selection pool used by receipts created before the personal collection.
export const SERIES = ['电影节','校园日常','电影幕后','体育运动','艺术探索','动态贴画','校园拾景','国际部日常','校园片场','社团时光','四季光影'];
export const STILLS = [
  ['slate','开机第一条','小羊驼在红幕前举起场记板',"First Take"],
  ['script','雨夜写作','小羊驼在窗边的台灯下构思剧本',"A Rainy Script"],
  ['imagine','纸上奇遇','一条发光的折纸鱼从小羊驼的书中游出',"A Paper Dream"],
  ['screen','天台放映','小羊驼抱着爆米花看露天电影',"Rooftop Cinema"],
  ['envelope','一封来信','小羊驼捧着一封带火漆印的信',"Sealed with Wax"],
  ['archive','胶片入库','小羊驼将胶片盒收进片库',"Film Vault"],
  ['focus','春日取景','小羊驼透过取景框看春天',"Spring in Frame"],
  ['editing','剪辑之夜','小羊驼戴着耳机在剪辑台前工作',"Late-night Edit"],
  ['sound','溪边收音','小羊驼在溪边采集自然声',"By the Stream"],
  ['redcarpet','首映之夜','小羊驼走在灯光闪烁的红毯上',"Premiere Night"],
  ['ticket','请入场','小羊驼在售票亭递出电影票',"Admit One"],
  ['award','金荷时刻','小羊驼捧起金色莲花奖杯',"Golden Lotus"],
  ['projection','光影之间','小羊驼在老式放映机旁看着光束',"Light and Shadow"],
  ['storyboard','故事分镜','小羊驼在画板上整理分镜',"Storyboards"],
  ['director','导演就位','小羊驼坐在导演椅上准备开拍',"Director on Set"],
  ['snow','校园初雪','小羊驼在校园里接住一片雪花',"First Snow"],
  ['filmstrip','一格一格','小羊驼对着灯光端详一段胶片',"Frame by Frame"],
  ['camera','晨光开拍','小羊驼在晨光中操作摄影机',"Morning Shoot"],
  ['foley','声音魔术','小羊驼用椰壳为电影拟音',"Foley Magic"],
  ['animate','微缩世界','小羊驼摆放定格动画的小兔子',"Tiny Worlds"],
  ['stars','追星的人','小羊驼在天台拍摄流星',"Star Chaser"],
  ['lotus','荷塘倒影','小羊驼在池边欣赏荷花',"Lotus Reflection"],
  ['lantern','新年灯火','小羊驼手提灯笼迎接新年',"New Year Lights"],
  ['curtaincall','幕布之后','小羊驼从红幕背后探出头',"Behind the Curtain"],
  ['morningbell','早安，校园','小羊驼背着书包穿过晨光里的校门',"Morning Bell"],
  ['library','书架之间','小羊驼坐在木梯上翻阅一本大书',"In the Stacks"],
  ['breakfast','晨间小笼包','小羊驼在食堂闻着刚出笼的包子',"Soup Dumplings"],
  ['greenhouse','第一片叶子','小羊驼在玻璃温室给嫩芽浇水',"First Leaf"],
  ['paperplane','顺风起飞','小羊驼在连廊里放飞纸飞机',"Paper Flight"],
  ['microscope','一滴水的世界','小羊驼在生物教室里观察显微镜',"A Drop of Water"],
  ['umbrella','听雨放学','小羊驼撑着透明雨伞从教学楼前走过',"After the Rain"],
  ['blackboard','几何课后','小羊驼在黑板上画圆和三角形',"Geometry Class"],
  ['windchime','风吹檐铃','小羊驼在校园长廊下倾听风铃',"Wind Chime"],
  ['planets','太阳系小讲堂','小羊驼拨动教室里的行星仪',"Solar System"],
  ['ginkgo','满地金黄','小羊驼在银杏道上扬起一捧黄叶',"Ginkgo Gold"],
  ['chalkyard','粉笔彩虹','小羊驼趴在操场边画粉笔彩虹',"Chalk Rainbow"],
  ['bicycle','单车花篮','小羊驼牵着一辆装满鲜花的自行车',"Basket of Blooms"],
  ['lunchbox','野餐时光','小羊驼在草坪上打开午餐盒',"Picnic Break"],
  ['bridge','桥上的朋友','小羊驼在石桥上看小鸭游过',"Bridge Buddies"],
  ['snowpal','雪人同学','小羊驼给小雪人安上胡萝卜鼻子',"Snow Friend"],
  ['postbox','写给明天','小羊驼把明信片投入绿色邮筒',"Dear Tomorrow"],
  ['notebook','窗边午睡','小羊驼在洒满阳光的课桌上打盹',"Window Nap"],
  ['lanes','放学路口','小羊驼等着校车驶到梧桐树下',"After School"],
  ['graduation','帽子飞起来','小羊驼把学士帽抛向晴空',"Caps in the Air"],
  ['instant','立等可取','小羊驼举着刚吐出照片的拍立得',"Instant Print"],
  ['darkroom','红光显影','小羊驼用夹子夹起暗房里的相纸',"In the Darkroom"],
  ['reflector','借一束光','小羊驼用反光板为花束补光',"Borrowed Light"],
  ['soundboom','举杆收声','小羊驼举着毛茸茸的长杆话筒',"Boom Operator"],
  ['macro','瓢虫特写','小羊驼趴在草丛里拍摄一只瓢虫',"Ladybug Close-up"],
  ['dolly','轨道开拍','小羊驼推动轨道上的电影摄影车',"Dolly Shot"],
  ['greenscreen','绿幕航天员','小羊驼穿着小宇航服站在绿幕前',"Green Screen"],
  ['splicer','胶片接合','小羊驼用接片器拼接两段胶片',"The Splice"],
  ['spotlight','追光师','小羊驼在剧场高处调试追光灯',"Followspot"],
  ['rainmachine','片场造雨','小羊驼在摄影棚里操作造雨机',"Making Rain"],
  ['aerial','云端取景','小羊驼操控航拍无人机',"Aerial View"],
  ['aquarium','水下机位','小羊驼透过水族箱拍摄金鱼',"Underwater Shot"],
  ['costume','戏服间的惊喜','小羊驼在服装间试戴一顶羽毛帽',"In Costume"],
  ['puppet','幕后的影子','小羊驼在灯下表演皮影戏',"Shadow Play"],
  ['colorgrade','给晚霞调色','小羊驼用调色台调整银幕上的晚霞',"Sunset Grading"],
  ['voice','对白录制','小羊驼在录音棚为角色配音',"Voice Recording"],
  ['propbox','道具箱里的星星','小羊驼从道具箱里取出发光的星星',"A Star Prop"],
  ['miniature','纸城夜景','小羊驼为微缩城市点亮最后一盏灯',"Paper City"],
  ['interview','校园小记者','小羊驼拿着采访话筒对镜头微笑',"Campus Reporter"],
  ['wrap','杀青花束','小羊驼在收工的片场抱着一大束花',"Wrap Flowers"],
  ['sprint','冲线时刻','小羊驼冲过跑道终点的彩带',"Finish Line"],
  ['baton','接力棒','小羊驼握着橙色接力棒在弯道上奔跑',"Relay Baton"],
  ['basketball','篮下出手','小羊驼跃起把篮球投向篮筐',"Layup"],
  ['football','弧线射门','小羊驼在草地球场踢出足球',"Curving Shot"],
  ['shuttle','羽球轻飞','小羊驼接住一颗飞来的羽毛球',"Shuttle Flight"],
  ['tabletennis','乒乓一拍','小羊驼在球桌前挥动红色球拍',"Quick Rally"],
  ['tennis','阳光发球','小羊驼在网球场抛起网球准备发球',"Sunlit Serve"],
  ['volleyball','高高托起','小羊驼在排球网边把球托起',"At the Net"],
  ['highjump','越过横杆','小羊驼跃过跳高横杆落向软垫',"High Jump"],
  ['balance','平衡木上','小羊驼在低矮平衡木上张开双臂',"Balance Beam"],
  ['skateboard','滑板小将','小羊驼戴着头盔在滑板场转弯',"Skate Park"],
  ['iceskate','冰上旋舞','小羊驼在冰场上旋转滑行',"Ice Dance"],
  ['skiing','雪道转弯','小羊驼在松林旁踏着双板滑雪',"On the Slopes"],
  ['climbing','再高一步','小羊驼在保护绳下攀上彩色岩点',"One More Hold"],
  ['paddling','湖心划桨','小羊驼穿着救生衣划着黄色皮艇',"Across the Lake"],
  ['frisbee','飞盘追风','小羊驼在足球场边跳起接飞盘',"Flying Disc"],
  ['baseball','棒球手套','小羊驼举起棒球手套准备接球',"Catcher’s Mitt"],
  ['cycling','林间骑行','小羊驼戴头盔沿着林荫道骑行',"Woodland Ride"],
  ['rope','课间跳绳','小羊驼在操场上跳绳',"Skipping Rope"],
  ['medal','领奖台上','小羊驼站上领奖台展示奖牌',"On the Podium"],
  ['canvas','把春天画下来','小羊驼在湖边用画笔描绘春色',"Painting Spring"],
  ['ceramics','陶轮慢转','小羊驼在陶艺教室用转盘做陶罐',"Potter’s Wheel"],
  ['papercut','窗花映雪','小羊驼把红色剪纸贴上窗户',"Paper Cutout"],
  ['musicroom','琴房独奏','小羊驼在音乐教室弹黑色三角钢琴',"Piano Solo"],
  ['drummer','鼓点响起','小羊驼坐在爵士鼓前挥舞鼓棒',"Drum Roll"],
  ['violin','弓弦之间','小羊驼在礼堂拉一把小提琴',"Bow and Strings"],
  ['stargaze','天文社之夜','小羊驼在圆顶天文台里仰望银河',"Astronomy Club"],
  ['robotics','机器小搭档','小羊驼在实验室里调试轮式机器人',"Robot Friend"],
  ['kite','放飞燕子','小羊驼在草坡上放一只燕子风筝',"Swallow Kite"],
  ['sailing','纸船远航','小羊驼送一艘纸船顺着小溪漂流',"Paper Boat"],
  ['campfire','帐篷旁的夜晚','小羊驼坐在帐篷旁烤一块棉花糖',"Campfire"],
  ['hiking','山顶来信','小羊驼背着登山包在山顶看日出',"Summit Postcard"],
  ['birdwatch','芦苇深处','小羊驼在芦苇旁用望远镜观鸟',"In the Reeds"],
  ['kitchen','烘焙社团','小羊驼在烘焙教室给饼干挤糖霜',"Baking Club"],
  ['chess','将军之前','小羊驼坐在窗边思考下一步棋',"Next Move"],
  ['gardening','收获一颗草莓','小羊驼在校园农圃摘草莓',"Berry Harvest"],
  ['soapbubbles','泡泡里的彩虹','小羊驼在草地上吹出彩色泡泡',"Bubble Rainbow"],
  ['origami','千纸鹤飞起来','小羊驼在教室里举起一只蓝色纸鹤',"Paper Cranes"],
  ['comet','月球漫步','小羊驼穿着宇航服在月球上跳起',"Moonwalk"],
  ['fireworks','下一帧见','小羊驼在校园草地上欣赏绽放的烟花',"Until Next Frame"],
  ["eastgate","校门初见","小羊驼背着相机包在校门前回头","Through the Gate","105","校园拾景","A little alpaca glances back with a camera bag at the school gate"],
  ["twinbirds","和风筝比高","小羊驼在红蓝风筝雕塑下抬头追一只真燕子","Higher Than the Kites","106","校园拾景","A little alpaca watches a swallow above two bright kite sculptures"],
  ["sundialpath","广场上的指南针","小羊驼沿着奥运青年营纪念广场的放射状铺地图案走过","A Compass of Stone","107","校园拾景","A little alpaca follows the radial paving of the Olympic Youth Camp Memorial Square"],
  ["glasshouse","玻璃里的云","小羊驼在白色立柱旁仰望玻璃幕墙映出的云","Clouds Behind Glass","108","校园拾景","A little alpaca admires clouds reflected in the glass behind white columns"],
  ["timepost","六色时光邮局","小羊驼叼着一封信在六色时光邮筒前挑选","Six Letters to Tomorrow","109","校园拾景","A little alpaca chooses one of six colorful postboxes for a letter"],
  ["heartgarden","爱在国际部","小羊驼在国际部爱心标牌旁眨眼留影","Love at 101ID","110","校园拾景","A little alpaca winks next to the heart sign at the International Department"],
  ["crimsonarc","长廊转角","小羊驼在国际部白栅栏旁追着一只黄色蝴蝶跑","Round the Corner","111","校园拾景","A little alpaca chases a yellow butterfly by the white picket fence"],
  ["petalwall","花墙书签","小羊驼站在春花掩映的砖墙旁看花瓣落进书页","A Petal Bookmark","112","校园拾景","A little alpaca watches a petal land in a book beside the blossom wall"],
  ["libraryreturn","图书馆的早班","小羊驼驮着借来的书来到图书馆弧形门廊前","First at the Library","113","校园拾景","A little alpaca carries books back to the curved library entrance"],
  ["buoyant","池畔的一枚气泡","小羊驼在石岸边看小喷泉溅起水珠","Floating by the Fountain","114","校园拾景","A little alpaca watches the spray of a tiny fountain beside a rock pool"],
  ["throughleaves","叶隙里的校徽","小羊驼在灰砖墙下看枝叶间的圆形校徽","A Crest Among Leaves","115","校园拾景","A little alpaca looks up at the school crest on a grey brick wall"],
  ["curtainhall","雨棚下的邀约","小羊驼叼着金色票根走到英才学院的玻璃雨棚下","An Invitation Under Glass","116","校园拾景","A little alpaca carries a golden ticket under the academy canopy"],
  ["sapphire","夜自习之后","小羊驼走出国际部灰砖楼门前的一片灯光","After Evening Study","117","校园拾景","A little alpaca steps out of a lit doorway after evening study"],
  ["redscreen","起跑之前","小羊驼戴着发带走过运动会红色大屏","Before the Starting Gun","118","校园拾景","A little alpaca warms up with a headband by the sports day display"],
  ["sundapple","荷塘边的逆光","小羊驼闭着眼在秋天的荷塘边晒太阳","A Pool of Amber","119","校园拾景","A little alpaca closes its eyes in the autumn sun beside the lotus pond"],
  ["snowroof","亭檐落雪","小羊驼在湖畔的雪亭前仰头看积雪滑落","Snow on the Eaves","120","校园拾景","A little alpaca looks up as snow slides off the lakeside pavilion"],
  ["willowbend","垂柳的帘子","小羊驼从湖边的柳条间探出头来","Behind the Willows","121","校园拾景","A little alpaca peeks through a curtain of willow leaves at the lake"],
  ["twocircles","院子里的两个圆","小羊驼歪头看圆形花窗投在地上的圆影","Two Circles","122","校园拾景","A little alpaca examines a circle of light in the red covered walkway"],
  ["snowlane","冬日拔河赛","小羊驼在国际部雪后的长道上发现一根拔河绳","The Tug of Winter","123","校园拾景","A little alpaca discovers a tug-of-war rope in the snowy school lane"],
  ["violetbell","最后一盏灯","小羊驼在楼前等最后一间教室熄灯","One Last Light","124","校园拾景","A little alpaca waits for the last classroom light to go out"],
  ["banting","新同学你好","小羊驼从讲台后探头迎接新同学","Hello, Classmates!","125","国际部日常","A little alpaca peeks over the lectern to greet the new class"],
  ["greenlockers","绿色柜门","小羊驼在绿白储物柜前发现一张蓝色便笺","A Note in the Locker","126","国际部日常","A little alpaca spots a blue note in a green classroom locker"],
  ["softlaunch","纸飞机着陆","小羊驼在课桌边迎来一架白色纸飞机","A Soft Landing","127","国际部日常","A little alpaca greets a white paper plane landing on a desk"],
  ["warmup","清晨的第一段路","小羊驼在白栅栏旁跨过石砖上的圆盖","The Morning Hop","128","国际部日常","A little alpaca hops over a round cover on the paved lane"],
  ["redpacket","储物柜里的年味","小羊驼端详敞开柜门里的小红包","A Little Red Envelope","129","国际部日常","A little alpaca finds a little red envelope in a locker"],
  ["chalkorbit","粉笔星轨","小羊驼望着黑板上绕行的小行星","Chalk Orbits","130","国际部日常","A little alpaca looks at the planets on a green chalkboard"],
  ["lunchtimenap","把阳光当毯子","小羊驼在教室窗边的阳光里午休","Wrapped in Sunlight","131","国际部日常","A little alpaca sleeps in a square of sunlight by a classroom window"],
  ["eraser","躲猫猫的板擦","小羊驼在讲台边找到了落下的板擦","The Missing Eraser","132","国际部日常","A little alpaca finds a fallen eraser near the lectern"],
  ["standup","开口的勇气","小羊驼对着讲台上的鹅颈麦克风试音","Ready to Speak","133","国际部日常","A little alpaca tries a microphone before speaking to the class"],
  ["clubwalk","走廊里的小展览","小羊驼沿红廊欣赏夹在绳上的校园摄影作品","The Corridor Gallery","134","国际部日常","A little alpaca studies the photos hung along the red corridor"],
  ["campusmap","找到了教室","小羊驼从一张校园地图后望向国际部院子","Finding the Classroom","135","国际部日常","A little alpaca peers over a folded campus map into the International Department courtyard"],
  ["buttonpin","一枚小胸章","小羊驼戴着荷花胸章走过新生欢迎会大屏","The Welcome Pin","136","国际部日常","A little alpaca wears a lotus badge at the welcome event"],
  ["filmfolder","借来的剧本","小羊驼在国际部教室门口衔着一叠装订好的剧本","A Borrowed Script","137","国际部日常","A little alpaca brings a bound script to the classroom in a blue folder"],
  ["readingring","领读员","小羊驼在蓝色座椅和书页之间开始晨读","Read Aloud","138","国际部日常","A little alpaca reads a picture book aloud among the blue classroom chairs"],
  ["crayontrail","滚走的彩铅","小羊驼跟着一支彩铅走进课桌间的过道","The Runaway Pencil","139","国际部日常","A little alpaca follows a rolling pencil down a classroom aisle"],
  ["screenbreak","课间的风","小羊驼倚着窗台望见一片飘动的蓝窗帘","Between Classes","140","国际部日常","A little alpaca enjoys the breeze through a blue classroom curtain"],
  ["pearbreak","课间雪梨","小羊驼嗅着课桌上一颗带叶子的梨","A Pear at Recess","141","国际部日常","A little alpaca sniffs a golden pear on a desk"],
  ["cornpatch","栅栏后的玉米","小羊驼发现国际部小菜园里的玉米穗","Corn by the Fence","142","国际部日常","A little alpaca finds an ear of corn behind the white garden fence"],
  ["skybridge","连廊尽头","小羊驼沿着小路去往国际部入口","At the Far End","143","国际部日常","A little alpaca walks toward the International Department entrance"],
  ["offbell","晚课的影子","小羊驼的耳朵在灯下投出一对长长的影子","Long Ears After Class","144","国际部日常","A little alpaca looks at its long ear shadows on the brick wall"],
  ["wishlocker","放学后的愿望","小羊驼在教室的红色挂饰下许愿","A Classroom Wish","145","国际部日常","A little alpaca makes a wish under the classroom decorations"],
  ["viewmask","圆窗取景器","小羊驼从红廊月洞窗后寻找开场镜头","The Opening Shot","146","校园片场","A little alpaca scouts an opening shot through the round window in the red corridor"],
  ["softbox","白伞里的光","小羊驼看着片场的柔光伞亮起来","The Softbox Blooms","147","校园片场","A little alpaca steps back as a large softbox lights up in the brick lane"],
  ["chalkcuts","一块黑板的分镜","小羊驼对照黑板上的四幅校园分镜","Four Chalk Frames","148","校园片场","A little alpaca studies four campus storyboard panels on the chalkboard"],
  ["minitrack","会动的小机位","小羊驼跟着贴地的迷你摄影车跑","The Rover Shot","149","校园片场","A little alpaca races after a low camera rover on the school path"],
  ["remotetake","倒计时三秒","小羊驼在爱心标牌旁等待定时快门","Three Seconds to Pose","150","校园片场","A little alpaca poses for a timed photo by the heart sign"],
  ["chromachart","色卡上的春天","小羊驼在花墙前看着摄影用的彩色色卡","Spring in Swatches","151","校园片场","A little alpaca matches a spring petal to a camera color chart"],
  ["watermike","水声从这里来","小羊驼戴着耳机听水下麦克风录到的声音","Below the Ripples","152","校园片场","A little alpaca listens to a hydrophone in the rock pool"],
  ["prismfilter","一条彩色的光","小羊驼在教室里试用棱镜滤镜","Prism on Set","153","校园片场","A little alpaca tests a prism that casts a rainbow across its cheek"],
  ["silentslate","默片的礼帽","小羊驼戴上小礼帽排演一场默片","In a Silent Film","154","校园片场","A little alpaca rehearses a silent comedy in a bowler hat"],
  ["lostcap","镜头盖去哪儿了","小羊驼在落叶间找到失踪的镜头盖","Where Is the Lens Cap?","155","校园片场","A little alpaca discovers a lost lens cap among autumn leaves"],
  ["foleytray","拟音盒子","小羊驼在一盒枯叶上踩出秋天的脚步声","Footsteps in a Box","156","校园片场","A little alpaca records the sound of fallen leaves in a Foley tray"],
  ["raincover","相机的小雨衣","小羊驼在红廊下守着披了雨衣的摄影机","A Raincoat for the Camera","157","校园片场","A little alpaca shelters beside a movie camera in a matching yellow raincoat"],
  ["pinkmark","粉色走位线","小羊驼在广场上找到自己的粉色走位标记","Hit Your Mark","158","校园片场","A little alpaca finds a pink stage mark on the plaza mosaic"],
  ["flightcase","器材箱开箱","小羊驼在片场器材箱里发现三枚镜头","Inside the Flight Case","159","校园片场","A little alpaca discovers three lenses in an open flight case"],
  ["timestream","延时拍摄的云","小羊驼在玻璃楼前等着延时摄影收工","A Sky in Fast Forward","160","校园片场","A little alpaca waits for a time-lapse of clouds over the glass building"],
  ["goldenspool","金色片盘","小羊驼在灯下端详旧电影的金属片盘","The Brass Reel","161","校园片场","A little alpaca peers through the holes of a brass movie reel"],
  ["quietset","开拍请安静","小羊驼在收音话筒前悄悄踮起蹄子","Quiet on Set","162","校园片场","A little alpaca tiptoes past a boom microphone on the quiet set"],
  ["picturewall","底片铺满墙","小羊驼在国际部教室的绿白柜门上看样片","Contact Sheets","163","校园片场","A little alpaca studies film prints attached to classroom lockers"],
  ["lakescreen","湖畔首映","小羊驼在湖边观看自己的校园短片","Lakeside Premiere","164","校园片场","A little alpaca watches a campus short film beside the lake"],
  ["petalwrap","最后一捧花瓣","小羊驼在英才学院的台阶上迎接杀青花雨","Petals at Wrap","165","校园片场","A little alpaca leaps amid paper petals at the end of filming"],
  ["radiohour","午间广播","小羊驼对着桌上的麦克风播报午间校讯","Lunchtime Radio","166","社团时光","A little alpaca presents the midday news at a classroom radio desk"],
  ["modelun","短短的发言","小羊驼在模拟联合国会场准备发言","A Delegate Speaks","167","社团时光","A little alpaca prepares a short speech at Model United Nations"],
  ["checkmatebell","赛钟响了","小羊驼和棋盘旁的计时钟一起等待落子","On the Clock","168","社团时光","A little alpaca watches a chess clock beside a game in progress"],
  ["gliderday","一架滑翔机","小羊驼跟着木制航模滑翔机跑过草地","Balsa Wings","169","社团时光","A little alpaca runs after a balsa wood model glider"],
  ["labfoam","泡泡喷泉","戴护目镜的小羊驼看着彩色泡沫冒出锥形瓶","Foam Fountain","170","社团时光","A little alpaca watches a fountain of colorful foam through safety goggles"],
  ["clubpress","刚出炉的校刊","小羊驼在社团义卖摊前读新一期校刊","Fresh Off the Press","171","社团时光","A little alpaca reads the new campus magazine at a charity stall"],
  ["origamiball","纸做的星球","小羊驼看着教室上方悬挂的折纸星球","Paper Planets","172","社团时光","A little alpaca looks up at folded paper planets in the classroom"],
  ["labyrinth","彩条迷宫","小羊驼沿着彩带迷宫送小车回到终点","Tape Maze","173","社团时光","A little alpaca guides a tiny robot through a tape maze"],
  ["acornstage","橡果剧场","小羊驼在红廊下观看微型舞台上的橡果偶戏","Acorn Theatre","174","社团时光","A little alpaca enjoys an acorn puppet show beneath the red arcade"],
  ["waterconcert","水杯音乐会","小羊驼听着玻璃水杯发出的不同音高","A Concert in Glass","175","社团时光","A little alpaca listens to the notes of seven glasses of colored water"],
  ["pennant","迎风的小队旗","小羊驼衔着蓝色队旗经过运动会大屏","A Flag in the Breeze","176","社团时光","A little alpaca carries a blue team pennant past the sports day display"],
  ["leafrelay","树叶接力","小羊驼衔着一枚梧桐叶跑过荷塘边的小径","The Leaf Relay","177","社团时光","A little alpaca races along the pond with a sycamore leaf as a baton"],
  ["archmaze","钻过彩环","小羊驼在国际部趣味运动会上跃过蓝色圆环","Through the Blue Hoop","178","社团时光","A little alpaca leaps through a low blue hoop in the snowy school lane"],
  ["orienteer","橙白打卡点","小羊驼在小石桥旁发现定向越野打卡旗","The Checkpoint","179","社团时光","A little alpaca finds an orienteering checkpoint beside the stone bridge"],
  ["sunhuddle","赛后的树荫","小羊驼在广场树下歇脚","Shade After the Race","180","社团时光","A little alpaca rests in the shade after a race"],
  ["calligraphy","墨色小荷","小羊驼在红廊里欣赏水墨荷花","Lotus in Ink","181","社团时光","A little alpaca admires an ink painting of a lotus in the covered walkway"],
  ["cyanotype","蓝晒的叶脉","小羊驼在白栅栏旁看新晒好的蓝色植物印画","Leaves in Cyanotype","182","社团时光","A little alpaca studies botanical cyanotypes drying at the white picket fence"],
  ["pocketweather","今天刮什么风","小羊驼研究社团气象站的小风杯","Which Way Is the Wind?","183","社团时光","A little alpaca looks up at the cups of a weather station spinning in the wind"],
  ["lotuslab","一滴水的平衡","小羊驼观察荷叶上滚动的水珠","A Drop in Balance","184","社团时光","A little alpaca watches a drop of water roll over a lotus leaf"],
  ["theatrebow","一个人的谢幕","小羊驼在舞台中央向观众鞠躬","A Solo Bow","185","社团时光","A little alpaca bows alone under the stage lights"],
  ["rainpearl","玉兰上的雨珠","小羊驼在春雨后的花墙边仰望玉兰花尖上的一颗水珠","A Pearl of Rain","186","四季光影","A little alpaca looks up at a raindrop on a magnolia by the spring blossom wall"],
  ["willowkiss","柳絮落鼻尖","小羊驼在石桥边被一小团柳絮挠得眯起了眼","A Ticklish Breeze","187","四季光影","A little alpaca squints as a tuft of willow fluff tickles its nose by the stone bridge"],
  ["rainbowgate","彩虹从校门升起","小羊驼背着书包望向校门石柱后的一道彩虹","Rainbow at the Gate","188","四季光影","A little alpaca watches a rainbow appear above the stone pillars of the school gate"],
  ["swallowhome","梁上的春天","小羊驼在国际部红廊下看屋檐边的燕巢","Under the Swallows’ Eaves","189","四季光影","A little alpaca looks up at a swallow’s nest under the red eaves at 101ID"],
  ["blossomwind","花瓣追着跑","小羊驼沿着花墙小跑，粉白花瓣随风追来","Petals in Pursuit","190","四季光影","A little alpaca trots along the blossom wall with a flurry of petals at its heels"],
  ["pondneedle","蜻蜓的停机坪","小羊驼在荷塘边看一只红蜻蜓落在芦苇尖上","A Dragonfly Lands","191","四季光影","A little alpaca watches a red dragonfly settle on a reed beside the lotus pond"],
  ["eavesdrop","檐下雨帘","小羊驼在国际部教学楼的玻璃雨棚下看雨滴溅开","Shelter from the Shower","192","四季光影","A little alpaca watches summer rain splash below the glass awning at 101ID"],
  ["fireflyarch","萤火绕花窗","小羊驼在暮色里的圆窗旁追随点点萤光","Fireflies at the Round Window","193","四季光影","A little alpaca follows the glow of fireflies by a round lattice window at dusk"],
  ["sunstudy","向日葵比身高","小羊驼在国际部白栅栏边仰望比自己高的向日葵","As Tall as Summer","194","四季光影","A little alpaca looks up at a tall sunflower leaning over the white fence at 101ID"],
  ["melonhour","半个西瓜的午后","小羊驼在教室的窗边望着桌上一盘冰西瓜","Watermelon Break","195","四季光影","A little alpaca admires a plate of chilled watermelon by the classroom window"],
  ["fanleaf","银杏小皇冠","小羊驼头戴银杏叶编成的小皇冠，站在金色的广场上","Crowned in Gold","196","四季光影","A little alpaca wears a crown of ginkgo leaves in the golden square"],
  ["persimmon","柿子滚到脚边","小羊驼在国际部小径上低头看一颗橙红的柿子","A Rolling Persimmon","197","四季光影","A little alpaca watches a ripe persimmon roll to a stop on the path at 101ID"],
  ["doublemoon","水里还有一个月亮","小羊驼卧在石桥边望着中秋月与水中倒影","Two Moons","198","四季光影","A little alpaca rests by the bridge watching the Mid-Autumn moon and its reflection"],
  ["paperlotus","莲灯照圆窗","小羊驼在国际部圆窗旁守着一盏暖色的纸莲灯","Paper Lotus Light","199","四季光影","A little alpaca keeps a glowing paper lotus company by the round window at 101ID"],
  ["mistpath","雾里的梧桐路","小羊驼背着书包穿过深秋晨雾中的湖畔梧桐路","Mist on the Lakeside Path","200","四季光影","A little alpaca walks to school beneath the plane trees on a misty autumn morning"],
  ["icefern","玻璃上的蕨叶","小羊驼隔着教室窗上的霜花望向冬日晨光","Frost Ferns","201","四季光影","A little alpaca looks through fern-like frost on a classroom window at first light"],
  ["snowpost","通往时光邮筒的脚印","小羊驼回望雪地里通向六色邮筒的两行蹄印","Tracks to the Postboxes","202","四季光影","A little alpaca looks back at tiny tracks leading to six colorful postboxes in the snow"],
  ["sugarberry","冬日糖葫芦","小羊驼在国际部教室里盯着窗边晶亮的冰糖葫芦","Candied Hawthorns","203","四季光影","A little alpaca admires a skewer of glistening candied hawthorns by the classroom window"],
  ["winterlamp","最后一盏路灯","小羊驼在国际部放学路上停在一盏暖黄的路灯下","The Last Lamp","204","四季光影","A little alpaca stops under a glowing streetlamp on the snowy lane at 101ID"],
  ["heartreel","下一帧，国际部","小羊驼和一台小摄影机在雪后的国际部爱心雕塑前迎接日出","Next Frame at 101ID","205","四季光影","A little alpaca greets the sunrise beside a film camera at the snow-dusted I love 101ID sculpture"]
].map(([key,title,alt,en,number,collection,altEn],index)=>({
  key,title,alt,en,index,altEn,serial:number??String(index+1).padStart(3,'0'),
  series:collection??SERIES[index<24?0:1+Math.floor((index-24)/20)],
  src:'./assets/alpaca/'+key+'.webp',thumb:'./assets/frames/'+key+'.jpg'
}));
export const PUBLIC_STILLS=STILLS.slice(0,24);
const byKey=new Map(STILLS.map(art=>[art.key,art]));
export const findStill=key=>byKey.get(key);

// Public numbers on animated stickers have an independent A-series. Never derive
// them from the number of stills. Stored draws use the permanent anim-* keys,
// while index remains the sequence for paging the combined album.
export const MOTIONS=[
  ['A001','hello','挥蹄问好','Hello There'],
  ['A002','action','开机打板','Action!'],
  ['A003','lotus','捧起金荷','Golden Lotus'],
  ['A004','leap','一跃而起','Jump for Joy'],
  ['A005','bow','谢谢大家','Take a Bow'],
  ['A006','breeze','清风拂面','A Gentle Breeze'],
  ['A007','stride','出发去片场','Off to the Set'],
  ['A008','trot','小跑去上课','Late for Class'],
  ['A009','spin','旋转登场','Grand Entrance'],
  ['A010','peek','探头看你','Peekaboo'],
  ['A011','wink','眨眼比心','A Little Wink'],
  ['A012','giggle','笑出声','Giggles'],
  ['A013','surprise','大吃一惊','What a Surprise!'],
  ['A014','curious','我有问题','Just Curious'],
  ['A015','sigh','委屈巴巴','Feeling Blue'],
  ['A016','focus','认真模式','In Focus'],
  ['A017','dream','睡个好觉','Sweet Dreams'],
  ['A018','puff','鼓鼓脸','Puffy Cheeks'],
  ['A019','kiss','送你一颗心','With Love'],
  ['A020','sing','唱段主题曲','Sing Along']
].map(([serial,slug,title,en],i)=>({
  key:'anim-'+slug, serial, title, en, alt:'小羊驼动态贴画，'+title, index:STILLS.length+i,
  animated:true, series:'动态贴画', src:'./assets/stickers/'+slug+'.webp',
  thumb:'./assets/frames/anim-'+slug+'.jpg',poster:'./assets/stickers/preview/'+slug+'.webp',gif:'./assets/stickers/gif/'+slug+'.gif'
}));
export const ARTWORK=[...STILLS,...MOTIONS];
const byMotion=new Map(MOTIONS.map(art=>[art.key,art]));
export const findMotion=key=>byMotion.get(key);
export const findArtwork=key=>findStill(key)||findMotion(key);

// The festival rolls over at midnight in Beijing, including for users abroad.
export const beijingDay=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
export function validCheckins(items){
  if(!Array.isArray(items))return false;
  const days=new Set();
  for(const item of items){
    if(!findStill(item?.key)||typeof item.at!=='string'||item.at.length!==24||days.has(item.day))return false;
    const ms=Date.parse(item.at);
    if(!Number.isFinite(ms)||new Date(ms).toISOString()!==item.at||item.day!==beijingDay(ms))return false;
    days.add(item.day);
  }
  return true;
}

// Only a recorded first draw or its public projection may appear on a
// receipt. Never infer archive artwork from a receipt identifier.
export function receiptStill(record) {
  return findArtwork(record?.illustrations?.[0]?.key ?? record?.illustration ?? record?.animation);
}

export function coverField(record){
  const art=receiptStill(record);
  return art?{illustration:art.key}:{};
}

function validLegacyDraws(record){
  const draws=record.illustrations;
  if(!Array.isArray(draws)||!draws.length||draws.length>9||
     new Set(draws.map(d=>d?.key)).size!==draws.length||
     draws.some(d=>!findStill(d?.key)))return false;
  if(Object.hasOwn(record,'illustration')&&record.illustration!==draws[0].key)return false;
  const current=Object.hasOwn(record,'animation');
  if(current&&!findMotion(record.animation))return false;
  const files=current?(record.fileIds??[]):[];
  if(!Array.isArray(files)||files.length>3||new Set(files).size!==files.length)return false;
  const tasks=new Set();
  for(const [i,d] of draws.entries()){
    if(i<files.length*2){
      if(!d.fileId||d.fileId!==files[Math.floor(i/2)]||d.task!=='')return false;
    }else if(Object.hasOwn(d,'fileId'))return false;
    else if(d.task===''){
      if(draws.length!==1)return false;
    }else{
      if(typeof d.task!=='string'||tasks.has(d.task)||!Array.isArray(record.checked)||!record.checked.includes(d.task))return false;
      tasks.add(d.task);
    }
  }
  return draws.length>=files.length*2&&tasks.size<=3;
}

// Registration advances one card from task 1. Both submission windows count
// as a single milestone regardless of whether the later one reuses the files.
export const STICKER_BUDGET=Object.freeze({launch:14,prepare:14,film:24});
export const PER_FILM=Object.values(STICKER_BUDGET).reduce((sum,n)=>sum+n,0);
function targetFor(stages){
  return (stages.has('launch')?STICKER_BUDGET.launch:stages.has('registration')?1:0)+
    (stages.has('prepare')?STICKER_BUDGET.prepare:0)+
    (stages.has('priority')||stages.has('regular')?STICKER_BUDGET.film:0);
}

export function validDraws(record){
  if(!Object.hasOwn(record,'stickerUnits'))
    return !Object.hasOwn(record,'bonusAnimations')&&!Object.hasOwn(record,'carry')&&validLegacyDraws(record);
  const {illustrations:draws,animation,bonusAnimations:bonus,stickerUnits:units,carry}=record;
  const files=record.fileIds??[];
  if(!Array.isArray(draws)||!Number.isSafeInteger(units)||units<0||units>PER_FILM||draws.length>units||
    !Array.isArray(files)||files.length>MAX_MATERIALS||new Set(files).size!==files.length||
    new Set(draws.map(d=>d?.key)).size!==draws.length||!findMotion(animation)||
    !Array.isArray(bonus)||bonus.length>PER_FILM/2||!bonus.every(findMotion)||
    (carry!==0&&carry!==1)||record.illustration!==(draws[0]?.key??animation))return false;
  const previousRemainder=bonus.length*2+carry-(units-draws.length);
  if(previousRemainder!==0&&previousRemainder!==1)return false;
  const motions=[animation,...bonus];
  if(new Set(motions).size!==Math.min(motions.length,MOTIONS.length))return false;
  return draws.every((d,i)=>{
    if(!findStill(d?.key))return false;
    if(i<files.length*2)return !!d.fileId&&d.fileId===files[Math.floor(i/2)]&&d.task==='';
    return !Object.hasOwn(d,'fileId')&&(d.task===''||
      typeof d.task==='string'&&Array.isArray(record.checked)&&record.checked.includes(d.task));
  });
}

export function illustrationsOf(record){
  if(validDraws(record))return record.illustrations;
  const saved=receiptStill(record);
  if(saved&&!saved.animated)return [{key:saved.key,task:''}];
  // Preserve album ownership from before draws were stored. This is never
  // copied to an archive, email, JSON export or PDF as a new draw.
  if(!record.id||record.illustrations||record.illustration||record.animation)return [];
  let value=0;
  for(const char of record.id)value=(Math.imul(value,31)+char.charCodeAt(0))>>>0;
  return [{key:PUBLIC_STILLS[value%PUBLIC_STILLS.length].key,task:''}];
}

export function rewardsOf(record){
  const items=illustrationsOf(record).slice();
  if(findMotion(record.animation))items.push({key:record.animation,task:''});
  for(const key of record.bonusAnimations||[])if(findMotion(key))items.push({key,task:'',bonus:true});
  return items;
}

// Reserve queued picks when possible, but never let a failed delivery count
// towards progress or turn someone else's last missing still into a duplicate.
function picker(pool,owned,pending,repeat){
  const used=new Set();
  return preferred=>{
    if(repeat&&used.size===pool.length)used.clear();
    const available=pool.filter(a=>!used.has(a.key));
    const fresh=available.filter(a=>!owned.has(a.key));
    const free=fresh.filter(a=>!pending.has(a.key));
    const choices=free.length?free:fresh.length?fresh:repeat?available:[];
    if(!choices.length)return;
    const card=choices.find(a=>a.key===preferred)||choices[Math.floor(Math.random()*choices.length)];
    used.add(card.key);return card.key;
  };
}

// A daily reward always stays a still, even after the last missing design.
export function dailyStill(owned,pending){
  return picker(STILLS,owned,pending,true)();
}

// A film's paid balance, as opposed to a particular receipt's file count,
// determines how much remains. This also tops up a partially credited older
// film when its owner next submits. No changes to historical receipts.
export function drawRewards(history,record,preferred={},checkins=[],giftKeys=[]){
  // Neither daily check-ins nor gifts spend any film's submission budget.
  const stages=new Set([record.stage]),owned=new Set([...giftKeys,...checkins.map(c=>c.key)]),pending=new Set(),seen=new Set();
  let paid=0,remainder=0;
  for(const prev of history){
    if(prev.id===record.id||seen.has(prev.id))continue;
    seen.add(prev.id);
    const stills=illustrationsOf(prev);
    const wallet=prev.sent?owned:pending;
    for(const art of stills)wallet.add(art.key);
    if(prev.animation)wallet.add(prev.animation);
    for(const key of prev.bonusAnimations||[])wallet.add(key);
    if(!prev.sent)continue;
    const units=prev.stickerUnits??stills.length;
    remainder+=units-stills.length;
    if(prev.project===record.project&&prev.stage!=='awards'){
      stages.add(prev.stage);
      paid+=units;
    }
  }
  const stickerUnits=record.stage==='awards'?0:Math.max(0,targetFor(stages)-paid);
  const staticPick=picker(STILLS,owned,pending,false),motionPick=picker(MOTIONS,owned,pending,true);
  const labels=[];
  for(const fileId of record.fileIds||[])labels.push({fileId,task:''},{fileId,task:''});
  const tasks=[...new Set(record.checked||[])];
  const illustrations=[];
  for(let i=0;i<stickerUnits;i++){
    const key=staticPick(preferred.illustrations?.[i]?.key);
    if(!key)break;
    const task=i>=labels.length&&tasks.length?tasks[(i-labels.length)%tasks.length]:'';
    illustrations.push({key,...(labels[i]||{task})});
  }
  // Keep one odd credit across films. The mandatory motion is independent
  // of exchanges. After the 20th motion only, repeated designs are possible.
  const spare=(remainder%2)+stickerUnits-illustrations.length;
  const animation=motionPick(preferred.animation);
  const bonusAnimations=Array.from({length:Math.floor(spare/2)},(_,i)=>motionPick(preferred.bonusAnimations?.[i]));
  return {illustrations,illustration:illustrations[0]?.key??animation,animation,
    bonusAnimations,stickerUnits,carry:spare%2};
}
