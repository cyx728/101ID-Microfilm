import {calendarUrl, stagePath} from './content.mjs';
import {TRACKS,submissionTimes} from './rules.mjs';
import {icon,link,button,notify,showDialog,esc} from './ui.mjs';
import {PUBLIC_URL} from './graph.mjs';
import {isEnglish} from './i18n.mjs';
import {pageHeading} from './shell.mjs';

// Each deadline is the last day before the configured exclusive end, in Beijing.
const beijingDay=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
const dateTag=ms=>{
  const iso=beijingDay(ms);
  return `<time datetime="${iso}">${iso.replaceAll('-','.')}</time>`;
};
const sections=[
  ['main','camera','实拍、纪录、剧情、定格或手绘等传统动画。片长 1–10 分钟。'],
  ['ai','film','用 AI 生成影像，或与 AI 协同创作。投稿时请附上创作过程说明。'],
  ['showcase','play','非竞赛展映。已有作品也可以来分享，和观众见面，不参与评奖。']
];
const crewPost=[
  '想拍的故事 / [一句话介绍]',
  '目前的分工 / [已有成员和职责]',
  '还缺的伙伴 / [岗位、人数]',
  '拍摄安排 / [预计时间、校内地点]',
  '感兴趣的同学或老师，欢迎在群里回复我！'
];

function deadlines(){
  return `<aside class="notice-dates panel" aria-labelledby="notice-dates-title">
    <h2 id="notice-dates-title">${icon('calendar',21)}重要时间节点</h2>
    <a href="${stagePath('priority')}"><span>第一轮优先提交截止</span>
      <div>${dateTag(submissionTimes.priorityEnd-1)}${icon('next',18)}</div></a>
    <a href="${stagePath('regular')}"><span>最终提交截止</span>
      <div>${dateTag(submissionTimes.regularEnd-1)}${icon('next',18)}</div></a>
    <p>标准轮于北京时间 3 月 30 日 00:00 开放。两个截止日均可全天提交。</p>
    <a class="text-link" download="微电影节启幕与投稿日历.ics" href="${calendarUrl}">${icon('download',17)}下载投稿日历</a>
    <div class="notice-links">${link('赛事说明与作品登记表','#/downloads?type=guides','secondary')}
      ${link('电影节沟通群','#/community','secondary','messages')}</div>
  </aside>`;
}
export function announcements(){
  return `${pageHeading('公告','','announcements-head')}
    <article class="wrap page-body festival-news" aria-labelledby="opening-title">
      <header class="notice-intro">
        <div><h2 id="opening-title"><span data-en="Beijing 101 International Division’s ">北京一零一中国际部</span><span>第二届微电影节正式启幕</span></h2>
          <p class="notice-invite">「金荷奖」向全体师生发出创作邀约</p>
          <p>青春的思绪不必只藏在心底，拿起镜头，把校园故事拍成短片！</p>
          <p>以校园为取景地，以奇思做脚本。无论是实拍纪实、脑洞剧情、手绘动画，还是 AI 人机协同影像，都可以在这里闪闪发光。</p>
          <div class="actions">${link('参赛报名','#/register')}${link('查看赛程','#/stage','secondary','calendar')}
            <button type="button" class="text-link" data-action="copy-invite">${icon('copy',16)}复制启幕文案</button></div>
        </div>
        <img src="./assets/alpaca/heartreel.webp" width="1440" height="810" alt="雪后的国际部，小羊驼和摄影机迎着朝阳">
      </header>
      <div class="notice-columns">
        <div class="notice-story">
          <section><h3>两大赛道与非竞赛影像广场</h3>
            <div class="notice-tracks">${sections.map(([id,glyph,body])=>`
              <a href="#/register?track=${id}">${icon(glyph,23)}
                <div><strong>${TRACKS[id].title}</strong><p>${body}</p></div>${icon('next',17)}
              </a>`).join('')}
            </div>
          </section>
          <section><h3>参加微电影节，你能收获什么？</h3>
            <ul class="notice-benefits">${[
              '从构思剧本、拍摄镜头到剪辑调色，在实战中学会与团队协作。',
              '校外行业专家、校内导师和学生代表联合评审，为作品提供专业反馈。',
              '优秀作品有机会在校园公开展映，并由组委会存档、宣传，留下专属的青春影像纪念。',
              '有机会角逐本届最高荣誉「金荷奖」。'
            ].map(item=>`<li>${icon('check',18)}<span>${item}</span></li>`).join('')}</ul>
          </section>
          <section><h3>和谁一起拍？</h3>
            <p>个人或团队均可参赛，团队最多 8 人。老师、同学都欢迎，鼓励跨班级、跨年级组队，让不同学科的创意碰撞！</p>
            <p>欢迎加入微电影节沟通群，寻找伙伴、咨询赛事，获取导师匹配和创作工作坊的最新消息。《赛事说明》和《作品登记表》也会在群内同步发放。</p>
            <a href="#/community" class="text-link">查看入群与组队方式 ${icon('right',17)}</a>
          </section>
        </div>
        ${deadlines()}
      </div>
      <footer class="notice-outro"><p>光影造梦，书写属于我们的校园影像故事</p>
        <strong>以影像为笔，书写我们的 101 种青春</strong></footer>
    </article>`;
}

export function community(){
  return `${pageHeading('社区','','community-head')}
    <div class="wrap page-body festival-news community-page">
      <section class="notice-intro" aria-labelledby="group-title">
        <div><h2 id="group-title">微电影节沟通群</h2>
          <p class="notice-invite">找伙伴，聊剧本，把点子拍成短片。</p>
          <p>请查看校内发布的微电影节通知，扫码加入沟通群。找不到入群方式时，可用学校账号登录，向组委会索取邀请。</p>
          <div class="actions">${link('联系组委会','#/contact','primary','messages')}${link('查看启幕公告','#/announcements','secondary')}</div>
        </div>
        <img src="./assets/alpaca/clubwalk.webp" width="1440" height="810" alt="小羊驼在国际部红廊里看校园摄影展">
      </section>
      <div class="notice-columns">
        <section class="crew-post" aria-labelledby="crew-post-title">
          <h3 id="crew-post-title">在群里发起组队</h3>
          <p>复制下面的招募文案，填好方括号里的内容，再自行发到校内沟通群。请勿公开手机号等个人信息。</p>
          <div class="crew-example panel"><div id="crew-example" tabindex="0">${crewPost.map(line=>`<p>${line}</p>`).join('')}</div>
            ${button('复制组队文案','copy-crew-post','copy','secondary small')}</div>
        </section>
        <section class="community-topics" aria-labelledby="topics-title">
          <h3 id="topics-title">沟通群里还可以做什么？</h3>
          <details open><summary>导师匹配与创作工作坊${icon('down',17)}</summary>
            <p>留意群内的匹配和报名通知。准备好一句话梗概和最想解决的问题，方便导师给出具体建议。</p>
            <a href="#/stage/prepare" class="text-link">创作准备 ${icon('right',16)}</a></details>
          <details><summary>赛事答疑与投稿${icon('down',17)}</summary>
            <p>提问时请说明参赛单元和所在阶段。涉及个人信息或回执号时，请单独联系组委会。</p>
            <a href="#/downloads?type=guides" class="text-link">赛事说明与作品登记表 ${icon('right',16)}</a></details>
          <details><summary>加入幕后工作${icon('down',17)}</summary>
            <p>想参与策展、传播、典礼或评审协调？留意组委会发布的任务集市消息，按通知认领感兴趣的任务。</p>
            <a href="#/stage/launch" class="text-link">启幕与组队 ${icon('right',16)}</a></details>
        </section>
      </div>
    </div>`;
}

// Share the public announcement only. A visitor's current URL can carry
// a project ID or sign-in state, so it must never be copied into this text.
export function invitation(english=false){
  const day=end=>beijingDay(end-1).replaceAll('-','.');
  const first=day(submissionTimes.priorityEnd),last=day(submissionTimes.regularEnd);
  const url=PUBLIC_URL+'#/announcements';
  if(english)return `🎥 Beijing 101 International Division’s 2nd Microfilm Festival is open!
🎬 The Golden Lotus invites all students and teachers to tell a campus story on film.

✅ Main Competition — Live action, documentary, fiction, stop motion or hand-drawn animation. Running time of 1–10 minutes.
✅ AI Cinema — AI-generated work and human–AI collaborations.
✅ Screening Plaza — Share a new or existing film outside the competition.

🎞️ Work with a crew from script to final cut. Get feedback from industry professionals, school mentors and student representatives. Selected films may be screened on campus, promoted and archived. Competition entries can win the Golden Lotus. 🏆

🙋 Enter solo or with a crew of up to eight. Students and teachers from different classes, grades and subjects are welcome. Join the festival group to find a crew, ask questions and hear about mentors and workshops.

⏰ Key dates (Beijing time)
Priority deadline — ${first}
Final deadline — ${last}

Find the group QR code in the school notice. The rules and entry form are also available in the group.
Festival announcement and registration — ${url}
🌈 101 ways to capture our youth on film`;
  return `🎥重磅｜北京一零一中国际部第二届微电影节正式启幕
【金荷奖】向全体师生发出创作邀约🎬
🍃青春的思绪不必只藏在心底，
🎞️拿起镜头，把校园故事拍成短片！
🏫以校园为取景地，以奇思做脚本，
无论是实拍纪实、脑洞剧情、手绘动画，还是 AI 人机协同影像，都可以在这里闪闪发光🌟

本次设置两大赛道➕非竞赛影像广场
✅主竞赛单元：实拍、纪录、剧情、定格手绘传统动画，1–10 分钟短片
✅AI 影像单元：AI 生成 / 人机协同创作
✅影像广场「非竞赛展映」：已有作品也可以参与展映分享，不参与评奖

✨参加微电影节你能收获什么💡
▪️实战锻炼剧本构思、镜头拍摄、剪辑调色、团队协作综合能力
▪️校外行业专家 + 校内导师 + 学生代表联合评审，获得专业反馈，能力提升
▪️优秀作品获得校园公开展映机会，拥有官方存档宣传，留下专属青春影像纪念
▪️有机会角逐本届最高荣誉「金荷奖」🏆

🙋欢迎大家加入沟通群，获取赛事答疑、导师匹配、创作工作坊一手信息，组队找伙伴更方便！
个人 / 团队均可参赛，团队最多 8 人，老师同学都欢迎👏
鼓励跨班级跨年级组队、跨学科碰撞创意！

⏰重要时间节点
▫️第一轮优先提交：${first}
▫️最终提交截止：${last}
🎞️光影造梦，书写属于我们的校园影像故事
请查看校内通知，扫码加入微电影节沟通群。
赛事说明和作品登记表文件群内同步发放，有任何疑问可以在群内提问～
官网公告与报名入口 ${url}
🌈以影像为笔，书写我们的 101 种青春`;
}
export async function copyInvite(){
  const text=invitation(isEnglish());
  try{
    await navigator.clipboard.writeText(text);
    notify('启幕文案和官网链接已复制。');
  }catch{
    if(!document.getElementById('opening-title'))return;
    showDialog(`<div class="modal-content"><h2 id="dialog-title">复制启幕文案</h2>
      <p>已选中文案，请使用设备的复制功能。</p>
      <textarea id="invite-copy" readonly rows="12" aria-labelledby="dialog-title" translate="no">${esc(text)}</textarea></div>`);
    document.getElementById('invite-copy').select();
  }
}
export async function copyCrewPost(){
  const example=document.getElementById('crew-example');
  if(!example)return;
  try{
    await navigator.clipboard.writeText(Array.from(example.children,node=>node.textContent).join('\n'));
    notify('组队文案已复制，填写后可发到校内沟通群。');
  }catch{
    if(!example.isConnected)return;
    example.focus();
    window.getSelection()?.selectAllChildren(example);
    notify('已选中文案，请使用设备的复制功能。','info');
  }
}
