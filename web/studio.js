// Camera Filters, Photobooth Templates, Dual Capture & Rich Caption Studio for Sona Web

export const QUICK_FILTERS = [
 {id:'original', name:'Gốc', icon:'◎', accent:'#ffffff', css:'none', vignette:0},
 {id:'digicam', name:'DIGICAM', icon:'📷', accent:'#b8dbff', css:'contrast(1.14) saturate(1.18) brightness(1.04) sepia(0.08)', vignette:0.35},
 {id:'pointshoot', name:'POINT & SHOOT', icon:'🎞', accent:'#ff9ec7', css:'contrast(1.08) saturate(1.12) brightness(1.05) hue-rotate(-6deg) sepia(0.1)', vignette:0.28},
 {id:'noir', name:'NOIR', icon:'◐', accent:'#cccccc', css:'grayscale(1) contrast(1.24) brightness(1.02)', vignette:0.35},
 {id:'disposable', name:'DISPOSABLE', icon:'📹', accent:'#73eb85', css:'contrast(1.1) saturate(1.16) sepia(0.22) hue-rotate(-10deg) brightness(1.02)', vignette:0.52},
 {id:'fisheye', name:'FISHEYE', icon:'◉', accent:'#ffc759', css:'contrast(1.1) saturate(1.12)', vignette:0.65, fisheye:true}
]

export const COLOR_PRESETS = [
 {id:'tonetay', name:'Tone Tây Trong Trẻo', accent:'#93c5fd', css:'saturate(0.86) contrast(1.12) brightness(1.05) hue-rotate(-4deg)', vignette:0.15},
 {id:'filmphai', name:'Film Phai Màu', accent:'#fde68a', css:'saturate(0.84) contrast(0.92) brightness(1.06) sepia(0.18)', vignette:0.25},
 {id:'nausocola', name:'Nâu Socola', accent:'#d97706', css:'sepia(0.38) contrast(1.12) saturate(0.82) brightness(0.95)', vignette:0.3},
 {id:'tranghong', name:'Trắng Hồng Ngọc Trai', accent:'#fbcfe8', css:'brightness(1.1) contrast(0.97) saturate(1.08) hue-rotate(-5deg)', vignette:0.1},
 {id:'kemmin', name:'Da Trắng Kem Mịn', accent:'#fef3c7', css:'brightness(1.11) contrast(0.95) saturate(0.95) sepia(0.06)', vignette:0.1},
 {id:'muoibien', name:'Muối Biển Douyin', accent:'#67e8f9', css:'brightness(1.06) contrast(1.06) saturate(1.1) hue-rotate(8deg)', vignette:0.18},
 {id:'demlunglinh', name:'Đêm Lung Linh', accent:'#c084fc', css:'contrast(1.18) saturate(1.22) hue-rotate(12deg) brightness(0.96)', vignette:0.42},
 {id:'fuji800', name:'Film Fuji Superia 800', accent:'#4ade80', css:'contrast(1.14) saturate(1.22) sepia(0.14) hue-rotate(-8deg)', vignette:0.3},
 {id:'camxanh', name:'Cam Xanh Neon', accent:'#fb923c', css:'contrast(1.2) saturate(1.32) hue-rotate(-12deg)', vignette:0.25}
]

export const ALL_FILTERS = [...QUICK_FILTERS, ...COLOR_PRESETS]

export const PHOTOBOOTH_TEMPLATES = [
 // 4 Ảnh
 {id:'pb4-locket', name:'Locket', slots:4, bg:['#17171a','#262118'], border:'#ffd84d', label:'LOCKET', badge:'✦'},
 {id:'pb4-gold', name:'Locket Gold', slots:4, bg:['#f5b82e','#d98a12'], border:'#fff3b0', label:'LOCKET GOLD', badge:'👑'},
 {id:'pb4-blue', name:'Locket Blue', slots:4, bg:['#1c64f2','#0f3482'], border:'#93c5fd', label:'LOCKET BLUE', badge:'💙'},
 {id:'pb4-kpop', name:'Photobooth K-Pop', slots:4, bg:['#3d1c59','#9d4edd'], border:'#ff99c8', label:'K-POP STUDIO', badge:'✨'},
 {id:'pb4-gem', name:'Đính Đá', slots:4, bg:['#12131a','#2a2d3e'], border:'#e2e8f0', label:'DIAMOND', badge:'💎'},
 // 3 Ảnh
 {id:'pb3-pink', name:'Hồng nhẹ nhàng', slots:3, bg:['#ffc8dd','#ffafcc'], border:'#ffffff', label:'SOFT PINK', badge:'🌸'},
 {id:'pb3-purple', name:'Tím mộng mơ', slots:3, bg:['#cdb4db','#a984c6'], border:'#ffffff', label:'DREAMY', badge:'🦋'},
 {id:'pb3-blue', name:'Xanh nhẹ nhàng', slots:3, bg:['#bde0fe','#90cdf4'], border:'#ffffff', label:'SKY BLUE', badge:'☁️'},
 {id:'pb3-cute', name:'Photo Cute', slots:3, bg:['#1e1b24','#342840'], border:'#ffe066', label:'PHOTO CUTE', badge:'🎞️'},
 // 2 Ảnh
 {id:'pb2-love', name:'Yêu nhau', slots:2, bg:['#ff5d8f','#ff87ab'], border:'#fff0f3', label:'LOVE YOU', badge:'💕'},
 {id:'pb2-sis', name:'Chị em', slots:2, bg:['#ff70a6','#ff9770'], border:'#ffffff', label:'BESTIES', badge:'🎀'},
 {id:'pb2-bro', name:'Chí Cốt', slots:2, bg:['#2b59c3','#253c78'], border:'#ffd166', label:'CHÍ CỐT', badge:'⚡'},
 {id:'pb2-wedding', name:'Đám cưới', slots:2, bg:['#d90429','#ef233c'], border:'#ffd166', label:'HAPPY DAY', badge:'💍'},
 // 1 Ảnh
 {id:'pb1-spotify', name:'Photobooth Spotify', slots:1, bg:['#121212','#1db954'], border:'#1ed760', label:'NOW PLAYING', badge:'♫'},
 {id:'pb1-kitty', name:'Hello Kitty', slots:1, bg:['#ffb3c6','#ff8fab'], border:'#ffffff', label:'HELLO KITTY', badge:'🎀'},
 {id:'pb1-y2k', name:'Y2K Party', slots:1, bg:['#240046','#00bbf9'], border:'#f15bb5', label:'Y2K PARTY', badge:'💿'},
 {id:'pb1-kawaii', name:'Kawaii', slots:1, bg:['#fde2e4','#fad2e1'], border:'#ff85a1', label:'KAWAII', badge:'🍓'}
]

export const CAPTION_STYLES = [
 {id:'standard', title:'Aa Văn bản', textColor:'#FFFFFFE6', bgColors:[], prefix:''},
 {id:'pink', title:'🎨 Màu sắc', textColor:'#FFFFFF', bgColors:['#FF5D8F','#9D4EDD'], prefix:'✨ '},
 {id:'weather', title:'☀️ Thời tiết', textColor:'#FFFFFF', bgColors:['#00B4D8','#0077B6'], prefix:'☀️ '},
 {id:'music', title:'🎵 Đang phát', textColor:'#FFFFFF', bgColors:['#1DB954','#126E34'], prefix:'🎵 '},
 {id:'breaking', title:'LIVE Tin nóng', textColor:'#FFFFFF', bgColors:['#E50914','#A4060E'], prefix:'LIVE · '},
 {id:'streak', title:'🔥 Streak', textColor:'#1A1200', bgColors:['#FFD166','#F77F00'], prefix:'🔥 '},
 {id:'quote', title:'❝ Trích dẫn', textColor:'#1A1A1A', bgColors:['#F8F9FA','#E2E8F0'], prefix:'❝ '}
]

export const SPOTIFY_SONGS = [
 {title:'ANH BIẾT RỒI · RHYDER', bg:['#166534','#064E3B']},
 {title:'Xin Đừng Lặng Im · SOOBIN', bg:['#1E3A8A','#1E40AF']},
 {title:'Anh Nhớ Ra · Vũ.', bg:['#7C2D12','#9A3412']},
 {title:'Đoạn Kết Mới · Hoàng Dũng', bg:['#581C87','#7E22CE']},
 {title:'Dự báo thời tiết hôm nay…', bg:['#9D174D','#BE185D']}
]

export const TREND_CAPTIONS = [
 'Đang trong quá trình ✨',
 'Ví mỏng nhưng lòng dày 💸',
 'Hết tiền nhưng vẫn chill 🧋',
 'Đi làm để đóng tiền mạng 😭',
 'Siêu đẹp trai 😎',
 'Hôm nay trời đẹp quá 🌤️'
]

export const TAG_PALETTES = [
 ['#7C3AED','#EC4899'],['#EA580C','#F59E0B'],['#EF4444','#F43F5E'],
 ['#10B981','#059669'],['#2563EB','#4F46E5'],['#8B5CF6','#6366F1']
]

export function applyFilterToCanvas(canvas, filter){
 if(!filter || filter.id==='original') return
 const ctx = canvas.getContext('2d')
 const s = canvas.width
 if(filter.vignette > 0){
  const g = ctx.createRadialGradient(s/2, s/2, s*0.26, s/2, s/2, s*0.72)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(0,0,0,${filter.vignette})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
 }
 if(filter.fisheye){
  const g = ctx.createRadialGradient(s/2, s/2, s*0.42, s/2, s/2, s*0.56)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.75)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
 }
}

function roundRect(ctx, x, y, w, h, r){
 ctx.beginPath()
 ctx.moveTo(x+r, y)
 ctx.arcTo(x+w, y, x+w, y+h, r)
 ctx.arcTo(x+w, y+h, x, y+h, r)
 ctx.arcTo(x, y+h, x, y, r)
 ctx.arcTo(x, y, x+w, y, r)
 ctx.closePath()
}

function drawCover(ctx, img, x, y, w, h, r){
 ctx.save()
 roundRect(ctx, x, y, w, h, r)
 ctx.clip()
 const scale = Math.max(w/img.width, h/img.height)
 const dw = img.width*scale, dh = img.height*scale
 ctx.drawImage(img, x+(w-dw)/2, y+(h-dh)/2, dw, dh)
 ctx.restore()
}

export function composeStudio(mode, shots, targetCanvas){
 const size = 1080
 targetCanvas.width = targetCanvas.height = size
 const ctx = targetCanvas.getContext('2d')
 ctx.clearRect(0,0,size,size)
 if(!shots.length) return
 if(mode.type === 'dual' && shots.length >= 2){
  drawCover(ctx, shots[0], 0, 0, size, size, 0)
  const pip = 320, margin = 46
  const x = mode.topLeft ? margin : size - margin - pip
  const y = margin
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  roundRect(ctx, x-8, y-8, pip+16, pip+16, 52)
  ctx.fill()
  ctx.restore()
  drawCover(ctx, shots[1], x, y, pip, pip, 44)
  return
 }
 if(mode.type === 'photobooth'){
  const t = mode.template
  const grad = ctx.createLinearGradient(0, 0, size, size)
  grad.addColorStop(0, t.bg[0])
  grad.addColorStop(1, t.bg[1])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  let rects = []
  if(t.slots === 4){
   const pad=54, gap=24, bot=96, cw=(size-pad*2-gap)/2, ch=(size-pad-bot-gap)/2
   rects = [[pad,pad,cw,ch],[pad+cw+gap,pad,cw,ch],[pad,pad+ch+gap,cw,ch],[pad+cw+gap,pad+ch+gap,cw,ch]]
  }else if(t.slots === 3){
   const pad=54, gap=24, bot=96, cw=(size-pad*2-gap)/2, ch=(size-pad-bot-gap)/2
   rects = [[pad,pad,cw,ch],[pad+cw+gap,pad,cw,ch],[pad,pad+ch+gap,size-pad*2,ch]]
  }else if(t.slots === 2){
   const pad=52, gap=24, bot=110, cw=(size-pad*2-gap)/2, ch=size-pad-bot-40
   rects = [[pad,pad+20,cw,ch],[pad+cw+gap,pad+20,cw,ch]]
  }else{
   const pad=72, bot=132
   rects = [[pad,pad,size-pad*2,size-pad-bot]]
  }
  rects.forEach(([x,y,w,h], i)=>{
   const shot = shots[Math.min(i, shots.length-1)]
   ctx.fillStyle = t.border
   roundRect(ctx, x-5, y-5, w+10, h+10, 34)
   ctx.fill()
   drawCover(ctx, shot, x, y, w, h, 30)
  })
  ctx.fillStyle = t.border
  ctx.font = '800 30px ui-rounded, "SF Pro Rounded", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`${t.badge}  ${t.label}  ·  SONA`, size/2, size-36)
  return
 }
 drawCover(ctx, shots[0], 0, 0, size, size, 0)
}
