export const studioTheme = `
:root{--ink:#152e2a;--muted:#536862;--line:#d9e3de;--brand:#006b55;--bg:#f3f6f3;--rail:clamp(215px,19vw,285px)}
[hidden]{display:none!important}
body{font-size:14px;line-height:1.5;letter-spacing:-.012em;height:100dvh;display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}
button,input,textarea,select{border:1px solid #cedbd5;border-radius:8px;font-size:14px;line-height:1.45;max-width:100%;min-width:0}
button{padding:8px 13px;font-weight:550;box-shadow:0 1px 2px #064f4205}
button:not(:disabled):hover,button.active{color:#006b55;background:#f4f7f5;border-color:#9ccbbc}
button.primary:not(:disabled):hover{color:white;background:#004e3f}
button:disabled,fieldset:disabled{opacity:.55;cursor:default}
:focus-visible{outline:3px solid #9ccbbc;outline-offset:2px}
small{color:var(--muted);font-size:13px} input{accent-color:var(--brand)}
.row,header,footer{display:flex;align-items:center;gap:10px}
header{padding:13px 24px;border-bottom:1px solid var(--line);min-height:68px}
header strong{display:flex;align-items:center;font-size:18px;letter-spacing:-.7px;gap:10px;padding-right:18px}
header strong span{background:var(--brand);border-radius:9px;color:white;font:bold 17px monospace;display:grid;place-items:center;width:32px;height:32px}
#project{border-left:1px solid var(--line);padding-left:22px;max-width:26vw;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
#headline{margin-left:auto;font-weight:600;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
#headline:before,.status{content:'';display:inline-block;border-radius:50%;width:8px;height:8px;background:#1ca77a;margin-right:7px}
#headline[data-phase=blocked]:before,#headline[data-phase=paused]:before{background:#ea9635}
#headline[data-phase=running]:before{background:var(--brand);box-shadow:0 0 0 4px #e2f3ec}
header:has(#cliRuntime:not([hidden])){flex-wrap:wrap}
header:has(#cliRuntime:not([hidden])) #headline:not([data-phase=running]),
header:has(#cliRuntime:not([hidden])) #headline:not([data-phase=running]) ~ #next{display:none}
body:has(#cliRuntime:not([hidden])) #run{display:none}
#cliRuntime{flex:1 0 100%;display:flex;align-items:center;gap:10px;padding:8px 12px;background:#f4f7f5;color:#006b55;border-radius:9px;font-size:13px;min-width:0}
#cliName{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:40%}
#cliClock{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}
#cliQuiet{color:#536862}
#stopCli{flex:none;margin-left:auto;color:#a52338;border-color:#e6bac3;padding:6px 12px}
#stopCli:hover{background:#fff5f6;border-color:#c97686;color:#912138}
#cliLimitHint{align-self:center}
@media(max-width:720px){
  #cliRuntime{flex-wrap:wrap;gap:4px 8px;padding:8px}
  #cliQuiet{flex-basis:100%;order:1}
  #cliName{flex:1}
}
#next{padding-inline:22px;margin-left:6px}
main{min-height:0;display:grid;grid-template-columns:var(--rail) minmax(0,1fr)}
nav{border-right:1px solid var(--line);min-height:0;display:flex;flex-direction:column;padding:22px 14px 16px}
nav>.row{padding:0 7px 14px;justify-content:space-between}
#add{padding:0;width:29px;height:29px;font-size:18px}
#tree{flex:1;overflow:auto;display:flex;flex-direction:column;gap:6px}
#tree button{text-align:left;padding:12px;border:1px solid transparent;box-shadow:none;overflow-wrap:anywhere}
#tree button.selected{background:#f4f7f5;color:#006b55}
#tree button div{display:flex;align-items:center;gap:5px;justify-content:space-between}
#tree button span{flex-shrink:0;font-size:11px;color:var(--muted);font-weight:500}
#tree button small{font-size:12px;font-weight:400}
#tree button:first-child{order:2;margin-top:auto;color:var(--muted)}
#stats{padding:18px 10px 0;border-top:1px solid var(--line);font-size:13px}
progress{width:100%;margin:9px 0 6px;display:block;appearance:none;background:#cedbd5;border:0;border-radius:6px;height:5px}
progress::-webkit-progress-bar{background:#cedbd5}
progress::-webkit-progress-value{background:var(--brand);border-radius:6px}
#work{overflow:auto;min-width:0;background:var(--bg);scrollbar-gutter:stable}
.wrap{max-width:1150px;margin:auto;padding:26px clamp(18px,3vw,48px) 44px}
.toolbar{margin-bottom:18px;gap:10px}
h1{font-size:23px;letter-spacing:-.8px;overflow-wrap:anywhere;line-height:1.3}
#urlPath{margin-right:auto;font:13px ui-monospace,monospace;overflow-wrap:anywhere}
#browserOpen{color:#006b55}
#summary{padding:12px 16px;background:#fff6e2;border-radius:10px;margin-bottom:12px;overflow-wrap:anywhere}
details,#frames,#live,.feedback{background:white;border:1px solid var(--line);border-radius:13px;margin-bottom:12px}
summary{padding:13px 18px;font-weight:600;display:flex;align-items:center;gap:12px}
summary:after{content:'';border:solid #536862;border-width:0 2px 2px 0;margin:0 3px 0 auto;flex:none;width:8px;height:8px;transform:rotate(-45deg)}
details[open]>summary:after{transform:translateY(-2px) rotate(45deg)}
summary::-webkit-details-marker{display:none}
#brief[open]>summary,#qaTools[open]>summary{border-bottom:1px solid var(--line)}
#editing{min-width:0;border:0;padding:18px 22px}
.briefBar{justify-content:flex-end}
#plain label{font-size:18px;font-weight:650}
#plain>.row{justify-content:space-between;margin:14px 0}
#request{padding:18px;line-height:1.7;min-height:180px;width:100%;resize:vertical;font-size:16px;background:#f4f7f5}
.versionTools{display:flex;flex-wrap:wrap;gap:6px}
.versionTools input{width:154px}
.actions{justify-content:flex-end;margin-top:14px}
#save{color:var(--brand);min-width:82px}
#markdown{display:flex;height:330px;margin:15px 0;background:#f4f7f5;border-radius:10px}
#markdown>*{font:14px/1.65 ui-monospace,monospace;padding:12px}
#lines{color:#536862;text-align:right;overflow:hidden}
#text{flex:1;resize:none}
#inspector{border-top:1px solid var(--line);margin-top:18px}
h2{font-size:16px;margin:15px 0}
#form{display:grid;grid-template-columns:1fr 1fr;gap:10px 28px}
#form label{display:flex;align-items:center;justify-content:space-between}
#form label>*{width:65%}
#history,#savedBriefs{max-height:270px;overflow:auto;white-space:pre-wrap;font-size:13px}
#history p,#savedBriefs pre{padding:10px;white-space:pre-wrap;overflow-wrap:anywhere}
#qaTools[open]{padding:0 18px 16px}
#qaTools[open]>summary{margin-inline:-18px}
.tools,.viewTools,.audit,.recordBar,#final,#simulation,.review{margin-top:14px}
#capture{margin-left:auto}
#design{max-width:45%}
.recordBar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.recordBar label{display:flex;align-items:center;gap:8px;font-weight:600}
#recordFeatures{appearance:none;width:36px;height:21px;padding:0;border:0;border-radius:12px;background:#536862;cursor:pointer}
#recordFeatures:before{content:'';display:block;margin:3px;width:15px;height:15px;border-radius:50%;background:white}
#recordFeatures:checked{background:var(--brand)}
#recordFeatures:checked:before{transform:translateX(15px)}
#final,#simulation{background:#f4f7f5}
#final .row,#final small,#simulation .row,#loadingNote{padding:0 15px 12px}
#final small{display:block}
#loadingSample{max-width:510px;margin:auto}
#loadingSample img{width:100%}
.review{display:grid;grid-template-columns:2fr 1fr;gap:14px;border-top:1px solid var(--line);padding-top:14px}
h3{font-size:15px}
#checks label{display:block;margin:5px 0;overflow-wrap:anywhere}
#live{width:100%;height:52vh;display:block}
#frameStart{width:100%;padding:26px;color:var(--brand);border:1px dashed #9ccbbc}
#frames{overflow:hidden;display:grid;grid-template-columns:1fr 1fr;gap:1px;background:#cedbd5}
figure{min-width:0;background:white}
figcaption{font-weight:550;padding:10px 16px;font-size:13px;border-bottom:1px solid var(--line);display:flex;gap:8px}
figure img{display:block;width:100%}
figure p{padding:35px;text-align:center}
#frames.solo{display:block}
#frames.solo figure:first-child{display:none}
#frames.solo figure>div{background:#e2f3ec}
#frames.solo #surface{width:fit-content;max-width:100%;margin:auto}
#frames.solo #actual{width:auto;max-height:40vh;max-width:100%}
#frames.overlay{grid-template-columns:1fr}
.overlay figure{grid-area:1/1}
.overlay figure+figure{background:transparent;opacity:var(--alpha,.5)}
.overlay figure+figure figcaption{visibility:hidden}
#surface{position:relative}
#pin{transform:translate(-50%,-50%);pointer-events:none}
#actual{cursor:crosshair}
#planQueue{display:grid;gap:4px;width:100%}#planQueue>div{display:flex;align-items:center;gap:6px;overflow-wrap:anywhere}#planQueue button{margin-left:auto;font-size:12px;padding:5px 8px}
#historyFilter{max-width:100%;padding:6px;border:1px solid #cedbd5;border-radius:7px;background:white;color:#334c45;font:inherit;font-size:13px}
#requestHelp{margin:8px 0 0;line-height:1.5}
#originNote{color:#006b55;font-size:13px}
#historyFilter{margin:8px 0}
.entry:focus{outline:2px solid var(--brand);outline-offset:-2px;background:#f4f7f5}

.feedback{padding:16px 20px;box-shadow:0 2px 5px #064f4205}
.feedback .row{justify-content:space-between}
.feedback h3{font-size:16px;margin:0}
.feedback textarea#requestText{border:0;padding:10px 0;margin:6px 0;font-size:15px;line-height:1.55;resize:vertical}
#location{margin-right:auto;border:0;color:#006b55;padding-left:0}
.feedback button.primary{border-radius:8px;background:var(--brand)}
#feedbackStatus:not(:empty){padding-top:10px}
#historyPanel details{border-color:var(--line);border-radius:12px}
#historyPanel summary{font-weight:600}
.entry img{max-width:100%;max-height:60vh;display:block;margin:auto}
.entry{overflow-wrap:anywhere}
.recordTools{display:flex;flex-wrap:wrap;gap:6px;margin-block:10px}
.recordTools button{font-size:13px}
footer{min-height:38px;padding:7px 20px;border-top:1px solid var(--line);font-size:13px;gap:4px;color:var(--muted)}
footer.bad{color:#ab293e}
footer.bad .status{background:#b73142}
#message{flex:1;max-height:44px;overflow:auto;overflow-wrap:anywhere}
#changes,#accept{padding:3px 10px;font-size:13px}

#qa:not(.hasShot) #historyPanel{margin-top:12px}
#frames.solo figure>div{background:#f4f7f5}
#frames.solo figure{height:100%;display:flex;flex-direction:column}
#frames.solo #surface{margin:auto}
input::file-selector-button{font:inherit;background:#f4f7f5;border:0;border-radius:6px;color:#006b55;padding:6px 10px;cursor:pointer;margin-right:7px}
#recordFeatures:disabled{opacity:.5}
#changes{border:0;color:#006b55;padding:3px}
#location:disabled{opacity:1;color:#536862}
.feedback textarea#requestText{border:1px solid #cedbd5;border-radius:8px;margin:12px 0;padding:12px;min-height:82px}
#historyPanel summary{list-style:none}
#historyPanel summary::-webkit-details-marker{display:none}
@media(min-width:1140px){
  #frames.solo #actual{max-height:49vh}
  .wrap{max-width:1440px}
}
@media(max-width:900px){
  #project,#framework{display:none}
  .wrap{padding:18px 14px}
  #form{grid-template-columns:1fr}
  .toolbar h1{max-width:100%}
  #editing{padding:14px}
}
@media(max-width:720px){
  body{display:block;overflow:auto;height:auto}
  header{padding:10px;gap:6px;flex-wrap:wrap;min-height:0}
  header strong{font-size:14px;padding:0;gap:6px}
  header strong span{width:25px;height:25px;font-size:13px}
  #headline{font-size:11px}
  #next{font-size:13px;padding:7px 10px;margin-left:auto}
  main{display:block}
  nav{padding:6px 12px;border-bottom:1px solid var(--line);border-right:0}
  nav>.row{padding:0}
  #tree{flex-direction:row}
  #tree button{min-width:118px;max-width:180px;flex:none;padding:6px}
  #tree button:first-child{margin:0}
  #tree button span,#tree progress,#progressBar{display:none}
  #stats{display:flex;flex-wrap:wrap;gap:3px 12px;justify-content:flex-start;padding:7px 0 0;word-break:keep-all}
  #stats>*{font-size:12px;white-space:nowrap}
  #work{overflow:visible;min-height:68vh}
  .wrap{padding:14px 10px}
  .toolbar{gap:6px}
  h1{font-size:18px}
  .toolbar button{padding:6px 9px;font-size:13px}
  .feedback{padding:12px}
  #frames:not(.overlay),.review{grid-template-columns:1fr}
  footer{position:sticky;bottom:0;background:white;z-index:20;padding:6px 10px}
  #qaTools[open]{padding:0 10px 12px}
  #qaTools[open]>summary{margin-inline:-10px}
  #qaTools select{max-width:100%}
}
#brief:not([open]):has(#run:not([hidden])){display:none}
.toolbar{flex-wrap:wrap;gap:7px}
.toolbar button{font-size:13px;padding:7px 10px}
#showChecks{color:#006b55;background:#f4f7f5;border-color:transparent}
#reviewPanel>.row{justify-content:space-between}
#workProgress{padding:16px;background:white;border-left:3px solid var(--brand);margin:0 0 16px;overflow-wrap:anywhere}
#workProgress p{margin-top:8px}
#qaTools:not([open]){border:0;margin:0;background:none}
#qaTools:not([open]) summary{padding:0 0 10px;color:var(--muted);font-size:13px;width:max-content}
#qaTools:not([open]) summary:after{margin-left:4px}
#live{height:clamp(260px,calc(100dvh - 520px),70vh)}
.nextCheck:not(:has(> :not([hidden]))){display:none}
.nextCheck{display:flex;align-items:center;gap:12px;background:#fff6e2;border-radius:10px;padding:8px 12px;margin-bottom:12px}
.nextCheck #summary{padding:0;margin:0;flex:1;min-width:0;font-size:13px}
.nextCheck button{padding:7px 10px;font-size:13px;flex:none}
@media(min-width:901px){#work:not(.itemDetail):has(.nextCheck > :not([hidden])) #live{height:clamp(220px,calc(100dvh - 635px),70vh)}}
@media(max-width:900px){.nextCheck{flex-direction:column;align-items:flex-start}}
#changeBox{margin-top:8px}
.feedback #changeBox textarea#requestText{min-height:60px;height:66px;padding:10px 12px}
#changeBox .attachRow{padding:4px 10px 7px}
.feedback{padding:13px 16px}
#feedbackStatus:empty{display:none}
#requestHelp{display:block;font-size:12px;margin:6px 0;color:var(--muted)}
.feedback .feedbackActions{justify-content:flex-end;gap:10px;font-size:13px}
.feedbackActions label{display:flex;align-items:center;gap:5px;cursor:pointer}
body.basic #deferRequest{display:none}
#deferRequest{display:flex;flex-wrap:wrap;gap:6px;margin-right:auto}
#deferRequest button{font-size:12px;padding:6px 10px}
#fix{padding:9px 22px;font-size:14px}
#qa:has(#live[hidden]) #location{margin:0}
@media(max-width:600px){#live{height:48dvh}.feedback .feedbackActions{gap:7px;font-size:12px}#fix{padding:8px 12px}#deferRequest{width:100%}}
.phaseTitle{margin:23px 0 10px;font-size:18px;color:var(--ink);letter-spacing:-.04em}
#brief,#qa,#reviewPanel,#requirementsProgress{scroll-margin-top:12px}
#sourceDialog{width:min(850px,92vw);max-height:85dvh;padding:18px;border:1px solid #cedbd5;border-radius:16px;box-shadow:0 12px 70px #152e2a38}
#sourceDialog::backdrop{background:#064f4277}
#sourceTitle{margin-right:auto;overflow-wrap:anywhere}
#sourceBody{margin-top:15px;overflow:auto;max-height:65dvh}
#sourceBody img{display:block;max-width:100%;margin:auto}
#sourceBody pre{white-space:pre-wrap;overflow-wrap:anywhere}
#brief .actions{display:flex;gap:6px;justify-content:flex-end;margin-top:16px}
#request{min-height:115px}
#editor,#qa,#plain,.attachments{min-width:0}
@media(max-width:640px){
#editing{padding:12px}
}
#brief .actions{flex-wrap:wrap}
#breakdown[open]{padding-bottom:16px}
#breakdown>p,#groupRows,#breakdown>.row{margin:10px 16px}
#breakdown>p{font-size:13px;color:var(--muted)}
#breakdown>.row{justify-content:flex-end}
#groupRows article{border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:12px}
#groupRows article>div{display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;gap:9px;padding:10px 14px;background:#f4f7f5}
#groupRows article>small{display:block;padding:0 15px 12px 43px;background:#f4f7f5;overflow-wrap:anywhere}
#groupRows input[type=checkbox]{width:17px;height:17px;margin:0;cursor:pointer}
#groupRows article>div:first-child input:not([type]){font-weight:700;font-size:16px;background:transparent;padding:3px;border-color:transparent}
#groupRows article>div:first-child input:hover{border-color:#9ccbbc}
#groupRows article>div.condition{background:white;border-top:1px solid var(--line);grid-template-columns:20px minmax(0,1fr)}
#groupRows .condition:has(:checked){border-left:3px solid #006b55;padding-left:11px}
#groupRows label{display:grid;grid-template-columns:60px minmax(0,1fr);color:var(--muted);font-size:12px;gap:4px;align-items:center}
#groupRows label+label{margin-top:5px}
#groupRows label input{width:100%;padding:6px 9px}
@media(max-width:640px){#groupRows label{grid-template-columns:1fr}#groupRows{margin:8px}}
#outlineHint,#outline>.row,#outlineEditor{margin:12px 16px}
#outline>.row{justify-content:flex-end}
#outlineHint{font-size:13px;color:var(--muted)}
#outline article{min-width:0;border:1px solid var(--line);border-radius:12px;overflow:hidden;margin:12px 0;background:white}
#outline article>button{margin:12px;color:var(--brand)}
.planHead{background:#f4f7f5;padding:12px}
.planHead>input{min-width:0;flex:1 1 150px;padding:6px 9px}
.planHead>input:first-child{font-size:16px;font-weight:700;color:#064f42}
#outline .branch{min-width:0;padding:12px 12px 8px;border-top:1px solid var(--line)}
#outline .branch>label{display:grid;grid-template-columns:68px minmax(0,1fr);align-items:center;gap:6px;font-size:13px;color:var(--muted);margin-bottom:6px}
#outline .branch input{padding:7px 10px;width:100%}
#outline .branch>label:first-child input{font-weight:600}
#outline .branch button{padding:5px 9px;margin:2px 5px 4px 0;font-size:12px}
#outline .branch button:first-of-type{color:var(--brand)}
#outline .branch button:last-of-type{color:#a8444f}
.branchChildren{margin:7px 0 0 9px;border-left:2px solid #9ccbbc}
#outline .branchChildren .branch{padding-right:0}
@media(max-width:640px){
#outlineEditor{margin:8px}
#outline .branch>label{grid-template-columns:minmax(0,1fr);gap:3px}
#outline .branch{padding-left:7px}
.branchChildren{margin-left:2px}
}
.planHead,#outline>.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#next.editorRun{display:none}
#arrangeChoice{display:inline-flex;align-items:center;gap:7px;font-size:13px;cursor:pointer;font-weight:550;white-space:nowrap}
#autoArrange{width:16px;height:16px;margin:0}
#arrangeHint{display:block;text-align:right;margin:9px 0 0;font-size:12px}
#brief .actions #save{margin-right:auto}
.composer{display:block;min-width:0;margin-top:12px;overflow:hidden;background:white;border:1px solid #cedbd5;border-radius:13px;transition:border-color .15s,box-shadow .15s}
.composer:focus-within,.composer.receiving{border-color:#006b55;box-shadow:0 0 0 3px #006b5515}
.composer.receiving{background:#f4f7f5;border-style:dashed}
.composer #request,.feedback .composer textarea#requestText{display:block;width:100%;padding:14px 16px;margin:0;background:transparent;border:0;outline:0;box-shadow:none;font-size:15px;min-height:110px;line-height:1.6;resize:vertical}
.composer textarea::placeholder{color:#536862}
.attachRow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:9px 12px;gap:5px}
.attachRow .pick{position:relative;overflow:hidden;display:inline-flex;align-items:center;cursor:pointer;gap:6px;color:#006b55;border-radius:8px;background:#f4f7f5;padding:7px 11px;font-size:13px;font-weight:620}
.pick:focus-within,.pick:hover{box-shadow:inset 0 0 0 1px #9ccbbc}
.attachRow .pick input[type=file]{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;padding:0;cursor:pointer}
.attachRow small{font-size:12px}
#linked,#planQueue{display:flex;flex-wrap:wrap;gap:7px;margin:0;padding:0 12px;width:auto}
#linked>div,#planQueue>div{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;flex-wrap:wrap;border-radius:8px;border:1px solid #cedbd5;background:#f4f7f5;padding:5px 8px;overflow-wrap:anywhere}
#linked small,#planQueue small{font-size:12px}
#linked button,#planQueue button,#linked a{padding:2px;border:0;box-shadow:none;background:none;color:#006b55;font-size:13px;overflow-wrap:anywhere;min-width:0;text-align:left}
#linked button[aria-label]{font-size:18px;color:#536862;line-height:1}
#linked:empty,#planQueue:empty{display:none}
@media(max-width:650px){#arrangeChoice{font-size:12px}#brief .actions #save{margin-right:0}#arrangeHint{text-align:left}}

/* Studio visual refinement */
:root{--mast:#142e29;--mint:#98e4c0;--mint-dim:#6fd1a3;--mint-soft:#e6f7ef;--ink-dim:#536862}
header{background:var(--mast);border-bottom:none;min-height:56px;padding:8px 20px}
header strong{color:white;font-size:16px;letter-spacing:-.5px;padding-right:14px}
header strong span{background:transparent;color:var(--mint)}
header strong svg{stroke:var(--mint);width:28px;height:21px;flex:none}
header strong svg path:last-child{stroke:var(--mint)}
#project{color:var(--mint-dim);border-left-color:rgba(152,228,192,.25);padding-left:16px;max-width:22vw}
#framework{color:var(--mint-dim);font-size:12px;font-weight:500}
#headline{color:var(--mint);font-size:12px;font-weight:600}
#headline:before,.status{background:var(--mint);box-shadow:0 0 0 2px #142e29}
#headline[data-phase=blocked]:before,#headline[data-phase=paused]:before{background:#f5b84f}
#headline[data-phase=running]:before{background:var(--brand);box-shadow:0 0 0 4px #235047}
header #modeToggle,header #next{border-radius:8px;font-size:13px;font-weight:600;padding:7px 16px;transition:background .15s,color .15s,border-color .15s,box-shadow .15s}
header #modeToggle{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#ebf6f2}
header #modeToggle:not(:disabled):hover,header #modeToggle[aria-pressed="true"]{background:var(--mint);border-color:var(--mint);color:var(--mast);box-shadow:0 0 0 3px #98e4c040}
header #modeToggle:focus-visible{outline:3px solid var(--mint);outline-offset:2px}
#next{background:var(--mint);border:1px solid var(--mint);color:var(--mast);box-shadow:0 1px 2px #0a1a16}
#next:not(:disabled):hover{background:#7fd6ad;border-color:#7fd6ad;box-shadow:0 2px 6px #0a1a1640}
#next:disabled{opacity:.45;cursor:not-allowed}
#cliRuntime{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#e1ede8}
#cliName{color:#ebf6f2}
#cliQuiet{color:var(--mint-dim)}
#stopCli{color:#fca5a5;border-color:#7f1d1d;background:rgba(127,29,29,.3)}
#stopCli:hover{background:rgba(127,29,29,.5);border-color:#991b1b;color:#fecaca}
@media(max-width:720px){
  header{padding:8px 12px;gap:6px}
  header strong{font-size:14px;padding-right:8px;gap:6px}
  header strong svg{width:22px;height:17px}
  #project{display:none}
  #framework{display:none}
  #headline{font-size:11px}
  #modeToggle,#next{font-size:12px;padding:6px 12px}
}
.wrap{max-width:1100px;padding:22px clamp(16px,2.5vw,40px) 36px}
.toolbar{align-items:flex-start;gap:8px;margin-bottom:14px}
#qaFile{font-size:20px;letter-spacing:-.6px;line-height:1.25;font-weight:700;color:var(--ink);margin:0}
#urlPath{font:12px ui-monospace,monospace;color:var(--ink-dim);margin-left:8px;margin-top:4px}
#tree button{padding:10px 12px;border-radius:10px;transition:background .12s,color .12s,box-shadow .12s}
#tree button:hover{background:var(--mint-soft)}
#tree button.selected{background:var(--mint-soft);color:var(--mast);box-shadow:inset 3px 0 0 var(--mint);border-color:transparent}
#tree button.selected span{color:var(--mint-dim)}
@media(max-width:720px){
  #tree button{min-width:100px;max-width:160px;padding:8px 10px}
  #tree button.selected{box-shadow:inset 2px 0 0 var(--mint)}
}
#live{border:1px solid rgba(20,46,41,.12);border-radius:14px;box-shadow:0 4px 16px #0a1a1608,0 1px 3px #0a1a1610;background:white}
#frames{background:rgba(20,46,41,.06);border-radius:12px;gap:1px}
figcaption{background:var(--mint-soft);border-bottom-color:rgba(20,46,41,.1);color:var(--mast);font-size:12px;font-weight:600;padding:8px 14px}
#frames.solo figure>div{background:white}
#historyPanel details{border:1px solid rgba(20,46,41,.1);border-radius:10px;background:white;margin-bottom:8px}
#historyPanel summary{padding:10px 14px;font-size:13px;font-weight:600;color:var(--ink);border-bottom:1px solid rgba(20,46,41,.08)}
#historyPanel summary:after{border-color:var(--ink-dim)}
#historyPanel details[open]>summary{border-bottom-color:rgba(20,46,41,.08)}
#historyPanel .entry{padding:10px 14px 12px;border-top:1px solid rgba(20,46,41,.06);font-size:12px;line-height:1.55}
#historyPanel .entry:first-child{border-top:none}
#historyPanel .entry img{max-height:45vh}
footer{border-top:1px solid rgba(20,46,41,.1);background:white;padding:6px 18px}
footer .status{background:var(--mint);box-shadow:0 0 0 2px var(--mast)}
@media(max-width:720px){
  footer{padding:6px 12px}
  .feedback{padding:10px 12px}
  .feedback .feedbackActions{gap:8px}
  .toolbar button,header #modeToggle,header #next{padding:8px 12px;font-size:13px;min-height:40px}
  #tree button{min-height:40px}
  .composer #request,.feedback .composer textarea#requestText{min-height:100px}
}
@media(max-width:480px){
  header{padding:6px 10px}
  header strong{font-size:13px}
  header strong svg{width:20px;height:15px}
  #headline{font-size:12px}
  .wrap{padding:16px 10px 24px}
  #qaFile{font-size:17px}
  #urlPath{font-size:11px}
}
`
