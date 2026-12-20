export const shots=[
 [1,'Signature','主视角'],[2,'Front Dial','正面'],[21,'Three-Quarter','斜侧'],[3,'Caseback','背透'],
 [8,'Calibre 8806','整枚机芯'],[9,'Balance','摆轮横桥'],[28,'Hairspring','硅游丝'],[18,'Escapement','同轴擒纵'],[22,'Rotor','自动摆陀'],
 [7,'Crown','表冠'],[16,'Helium Valve','排氦阀'],[5,'Dial Detail','盘面细节'],[6,'Sapphire','表镜与表圈'],[13,'Profile','表带与侧面'],[11,'Exploded','整表拆解'],[27,'Architecture','机芯拆解']
]
export const parts={
 sapphire:['Sapphire Crystal','蓝宝石表镜','拱形前镜保护表盘和指针。斜看时，边缘的折射与反光会比中心更明显。'],
 bezel:['Diving Bezel','单向潜水表圈','把零点对准分针，就能读出经过的分钟。表圈只允许逆时针调节，可减少意外低估经过时间的风险。'],
 dial:['Ceramic Dial','陶瓷表盘','雕刻后留下凸起的波纹。不同表面以不同角度反光，让黑色纹路和刻度在转动时显现。'],
 hands:['Skeleton Hands','镂空指针','时、分、秒针各自绕中心轴转动。夜光分针呈绿色，便于和表圈零点搭配读时。'],
 case:['Ceramic Case','陶瓷表壳','表壳承托机芯并连接表带。扭转表耳让抛光与拉丝表面在侧光下交替显现。'],
 strap:['Rubber Strap','橡胶表带','表带端部贴合表壳曲面，弹簧杆将它固定在表耳之间，另一端通过针扣调节。'],
 crown:['Winding Crown','旋入式表冠','表冠通过柄轴连接上链与拨针机构，旋紧后配合密封结构保护机芯。'],
 valve:['Helium Escape Valve','排氦阀','在饱和潜水的减压阶段，阀门可让积聚在表壳内部的氦气逸出，减小内外压差。'],
 back:['Exhibition Caseback','透明底盖','背面的蓝宝石窗口让人看见摆陀、夹板和摆轮。环形外框将窗口固定在表壳背面。'],
 rotor:['Winding Rotor','自动上链摆陀','偏心配重随手腕姿态变化而转动。自动上链机构利用它的运动给发条补充能量。'],
 winding:['Automatic Winding','双向上链轮组','换向与减速轮组把摆陀不同方向的转动传向条盒。本模型展示其构造，未模拟棘爪的逐齿作用。'],
 barrel:['Mainspring Barrel','发条盒','卷绕的主发条储存机械能，逐渐释放时驱动走时轮系。拆开上盖可以看到盘绕的发条。'],
 train:['Going Train','走时轮系','轮片与小齿轴逐级传递扭矩。各轮转速由齿数比决定，末端连接擒纵机构。'],
 balance:['Balance Wheel','摆轮','摆轮和游丝共同决定走时节奏。每秒往复摆动 3.5 次，对应每秒七个半振动。'],
 spring:['Silicon Hairspring','硅游丝','细小的螺旋弹簧为摆轮提供回复力。观察它随摆轮张合，外端固定在外桩附近。'],
 escape:['Co-Axial Escapement','同轴擒纵机构','擒纵轮与擒纵叉按节拍释放轮系，并向摆轮补充维持振动所需的能量。这里的接触动作是示意。'],
 jewel:['Jewel Bearings','红宝石轴承','轮轴细小的轴尖在宝石孔中转动。坚硬而光滑的接触面有助于减少磨损。'],
 balanceBridge:['Balance Bridge','摆轮横桥','横跨摆轮的支架承托上方轴承，并与主夹板一同确定摆轴的位置。'],
 plate:['Mainplate','主夹板','机芯的承载基础。孔位、凹槽和支柱确定各组轮轴及夹板的位置关系。'],
 bridge:['Movement Bridges','机芯夹板','夹板与主夹板共同支承轮轴。金属表面的弧形日内瓦纹随光线方向变化。']
}
const paths={
 moon:'M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
 reset:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 shrink:'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.4 9a2.65 2.65 0 1 1 4.1 2.3c-1.4.95-1.5 1.4-1.5 2.35M12 17h.01',
 left:'M14.8 5.6L8.4 12l6.4 6.4',right:'M9.2 5.6l6.4 6.4-6.4 6.4',smallDown:'M5 9l7 7 7-7',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',
 rotate:'M5 16C1 14 1 10 6 8c6-2.6 16-.5 16 4 0 3-4 5-11 5m3-3-3 3 3 3M12 3v7m0 2v1',
 bezel:'M20.6 9a9 9 0 1 1-17.2 0M9.5 3h5L12 7zM6 12h1.2M17 12h1.2M12 17v1.2M7.5 16.5l.9-.9M16.5 16.5l-.9-.9',
 inspect:'M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11',
 hide:'M3 3l18 18M10 5.6c5-1.2 9 2 12 6.4l-3 3.5M14 18.3C9 20 4 15.6 2 12l3-4M10 10a3 3 0 0 0 4 4',
 show:'M2 12q10-14 20 0-10 14-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 watch:'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M8 6l1-4h6l1 4M8 18l1 4h6l1-4M9 10l3 2 4-3',
 gear:'M10 2h4l.6 2.6 2 .8L19 4l2 3-1.5 2.1.7 1.8 2 .6v2.8l-2.3.5-.7 1.7 1 2-2.7 2.4-2-1.4-1.5.6-.6 2H10l-.6-2.3-1.7-.7-2.1 1.2-2.4-2.7 1.3-2-.7-1.7L2 13.4V10l2.2-.5.8-1.8-1.2-2L6.5 3.5l2 1.3L10 4zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 macro:'M16 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M14 15l7 7M7 10h5M9.5 7.5v5',
 close:'M6 6l12 12M6 18 18 6',ccw:'M4 5v6h6M4 11a8 8 0 1 1 3 8',
 play:'M6 4l13 8-13 8z',pause:'M8 5v14M16 5v14',reverse:'M17 5L6 12l11 7z',
 assemble:'M3 5l9 5 9-5M3 19l9-5 9 5M12 2v7M12 15v7'
}
export const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[n]+'"/></svg>'
