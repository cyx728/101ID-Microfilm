// Keep this order fixed. A receipt's random ID picks the same still on every
// device, including the archive, mail attachments and local exports.
export const STILLS = [
  ['slate','开机第一条','小羊驼在红幕前举起场记板'],
  ['script','雨夜写作','小羊驼在窗边的台灯下构思剧本'],
  ['imagine','纸上奇遇','一条发光的折纸鱼从小羊驼的书中游出'],
  ['screen','天台放映','小羊驼抱着爆米花看露天电影'],
  ['envelope','一封来信','小羊驼捧着一封带火漆印的信'],
  ['archive','胶片入库','小羊驼将胶片盒收进片库'],
  ['focus','春日取景','小羊驼透过取景框看春天'],
  ['editing','剪辑之夜','小羊驼戴着耳机在剪辑台前工作'],
  ['sound','溪边收音','小羊驼在溪边采集自然声'],
  ['redcarpet','首映之夜','小羊驼走在灯光闪烁的红毯上'],
  ['ticket','请入场','小羊驼在售票亭递出电影票'],
  ['award','金荷时刻','小羊驼捧起金色莲花奖杯'],
  ['projection','光影之间','小羊驼在老式放映机旁看着光束'],
  ['storyboard','故事分镜','小羊驼在画板上整理分镜'],
  ['director','导演就位','小羊驼坐在导演椅上准备开拍'],
  ['snow','校园初雪','小羊驼在校园里接住一片雪花'],
  ['filmstrip','一格一格','小羊驼对着灯光端详一段胶片'],
  ['camera','晨光开拍','小羊驼在晨光中操作摄影机'],
  ['foley','声音魔术','小羊驼用椰壳为电影拟音'],
  ['animate','微缩世界','小羊驼摆放定格动画的小兔子'],
  ['stars','追星的人','小羊驼在天台拍摄流星'],
  ['lotus','荷塘倒影','小羊驼在池边欣赏荷花'],
  ['lantern','新年灯火','小羊驼手提灯笼迎接新年'],
  ['curtaincall','幕布之后','小羊驼从红幕背后探出头']
].map(([key,title,alt],index)=>({
  key,title,alt,index,src:'./assets/alpaca/'+key+'.webp',thumb:'./assets/frames/'+key+'.jpg'
}));

export function receiptStill(id) {
  let value=0;
  for (const char of String(id)) value=(Math.imul(value,31)+char.charCodeAt(0))>>>0;
  return STILLS[value%STILLS.length];
}
