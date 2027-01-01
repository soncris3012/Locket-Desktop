package com.soncris3012.sona;

import android.graphics.*;

final class Studio {
    static final class Filter {
        final String id, name;
        final float sat, contrast, bright, sepia, vignette;
        final boolean fisheye;
        Filter(String id, String name, float sat, float contrast, float bright, float sepia, float vignette, boolean fisheye) {
            this.id = id; this.name = name; this.sat = sat; this.contrast = contrast;
            this.bright = bright; this.sepia = sepia; this.vignette = vignette; this.fisheye = fisheye;
        }
    }

    static final Filter[] QUICK_FILTERS = {
        new Filter("original", "Gốc", 1f, 1f, 0f, 0f, 0f, false),
        new Filter("digicam", "DIGICAM", 1.18f, 1.14f, 8f, 0.08f, 0.35f, false),
        new Filter("pointshoot", "POINT & SHOOT", 1.12f, 1.06f, 10f, 0.12f, 0.28f, false),
        new Filter("noir", "NOIR", 0f, 1.24f, 4f, 0f, 0.35f, false),
        new Filter("disposable", "DISPOSABLE", 1.15f, 1.08f, 6f, 0.22f, 0.52f, false),
        new Filter("fisheye", "FISHEYE", 1.1f, 1.1f, 0f, 0f, 0.72f, true)
    };

    static final Filter[] COLOR_PRESETS = {
        new Filter("tonetay", "Tone Tây Trong Trẻo", 0.86f, 1.12f, 10f, 0f, 0.15f, false),
        new Filter("filmphai", "Film Phai Màu", 0.84f, 0.92f, 12f, 0.18f, 0.25f, false),
        new Filter("nausocola", "Nâu Socola", 0.82f, 1.12f, -8f, 0.38f, 0.30f, false),
        new Filter("tranghong", "Trắng Hồng Ngọc Trai", 1.08f, 0.97f, 18f, 0.05f, 0.10f, false),
        new Filter("kemmin", "Da Trắng Kem Mịn", 0.95f, 0.95f, 20f, 0.06f, 0.10f, false),
        new Filter("muoibien", "Muối Biển Douyin", 1.10f, 1.06f, 12f, 0f, 0.18f, false),
        new Filter("demlunglinh", "Đêm Lung Linh", 1.22f, 1.18f, -6f, 0f, 0.42f, false),
        new Filter("fuji800", "Film Fuji Superia 800", 1.22f, 1.14f, 4f, 0.14f, 0.30f, false),
        new Filter("camxanh", "Cam Xanh Neon", 1.32f, 1.20f, 0f, 0.10f, 0.25f, false)
    };

    static final class Booth {
        final String name, label, badge;
        final int slots, bg1, bg2, border;
        Booth(String name, int slots, int bg1, int bg2, int border, String label, String badge) {
            this.name = name; this.slots = slots; this.bg1 = bg1; this.bg2 = bg2;
            this.border = border; this.label = label; this.badge = badge;
        }
    }

    static final Booth[] BOOTHS = {
        new Booth("Locket (4 ảnh)", 4, 0xff17171a, 0xff262118, 0xffffd84d, "LOCKET", "✦"),
        new Booth("Locket Gold (4 ảnh)", 4, 0xfff5b82e, 0xffd98a12, 0xfffff3b0, "LOCKET GOLD", "👑"),
        new Booth("Locket Blue (4 ảnh)", 4, 0xff1c64f2, 0xff0f3482, 0xff93c5fd, "LOCKET BLUE", "💙"),
        new Booth("Photobooth K-Pop (4 ảnh)", 4, 0xff3d1c59, 0xff9d4edd, 0xffff99c8, "K-POP STUDIO", "✨"),
        new Booth("Hồng nhẹ nhàng (3 ảnh)", 3, 0xffffc8dd, 0xffffafcc, 0xffffffff, "SOFT PINK", "🌸"),
        new Booth("Tím mộng mơ (3 ảnh)", 3, 0xffcdb4db, 0xffa984c6, 0xffffffff, "DREAMY", "🦋"),
        new Booth("Photo Cute (3 ảnh)", 3, 0xff1e1b24, 0xff342840, 0xffffe066, "PHOTO CUTE", "🎞"),
        new Booth("Yêu nhau (2 ảnh)", 2, 0xffff5d8f, 0xffff87ab, 0xfffff0f3, "LOVE YOU", "💕"),
        new Booth("Chí Cốt (2 ảnh)", 2, 0xff2b59c3, 0xff253c78, 0xffffd166, "CHÍ CỐT", "⚡"),
        new Booth("Photobooth Spotify (1 ảnh)", 1, 0xff121212, 0xff1db954, 0xff1ed760, "NOW PLAYING", "♫"),
        new Booth("Hello Kitty (1 ảnh)", 1, 0xffffb3c6, 0xffff8fab, 0xffffffff, "HELLO KITTY", "🎀"),
        new Booth("Y2K Party (1 ảnh)", 1, 0xff240046, 0xff00bbf9, 0xfff15bb5, "Y2K PARTY", "💿")
    };

    static final class CaptionStyle {
        final String title, textColor, prefix;
        final String[] bgColors;
        CaptionStyle(String title, String textColor, String[] bgColors, String prefix) {
            this.title = title; this.textColor = textColor; this.bgColors = bgColors; this.prefix = prefix;
        }
    }

    static final CaptionStyle[] CAPTION_STYLES = {
        new CaptionStyle("Aa Văn bản", "#FFFFFFE6", new String[]{}, ""),
        new CaptionStyle("🎨 Màu sắc", "#FFFFFF", new String[]{"#FF5D8F", "#9D4EDD"}, "✨ "),
        new CaptionStyle("☀️ Thời tiết", "#FFFFFF", new String[]{"#00B4D8", "#0077B6"}, "☀️ "),
        new CaptionStyle("🎵 Đang phát", "#FFFFFF", new String[]{"#1DB954", "#126E34"}, "🎵 "),
        new CaptionStyle("LIVE Tin nóng", "#FFFFFF", new String[]{"#E50914", "#A4060E"}, "LIVE · "),
        new CaptionStyle("🔥 Streak", "#1A1200", new String[]{"#FFD166", "#F77F00"}, "🔥 "),
        new CaptionStyle("❝ Trích dẫn", "#1A1A1A", new String[]{"#F8F9FA", "#E2E8F0"}, "❝ ")
    };

    static final String[][] SPOTIFY_SONGS = {
        {"ANH BIẾT RỒI · RHYDER", "#166534", "#064E3B"},
        {"Xin Đừng Lặng Im · SOOBIN", "#1E3A8A", "#1E40AF"},
        {"Anh Nhớ Ra · Vũ.", "#7C2D12", "#9A3412"},
        {"Đoạn Kết Mới · Hoàng Dũng", "#581C87", "#7E22CE"}
    };

    static final String[] TREND_CAPTIONS = {
        "Đang trong quá trình ✨",
        "Ví mỏng nhưng lòng dày 💸",
        "Hết tiền nhưng vẫn chill 🧋",
        "Đi làm để đóng tiền mạng 😭",
        "Siêu đẹp trai 😎",
        "Hôm nay trời đẹp quá 🌤️"
    };

    static Bitmap applyFilter(Bitmap src, Filter f) {
        if (src == null || f == null || "original".equals(f.id)) return src;
        int w = src.getWidth(), h = src.getHeight();
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        ColorMatrix cm = new ColorMatrix();
        cm.setSaturation(f.sat);
        float c = f.contrast, t = (-0.5f * c + 0.5f) * 255f + f.bright;
        ColorMatrix contrastM = new ColorMatrix(new float[]{
            c, 0, 0, 0, t,
            0, c, 0, 0, t,
            0, 0, c, 0, t,
            0, 0, 0, 1, 0
        });
        cm.postConcat(contrastM);
        if (f.sepia > 0f) {
            float s = f.sepia, inv = 1f - s;
            ColorMatrix sep = new ColorMatrix(new float[]{
                inv + s * 0.393f, s * 0.769f, s * 0.189f, 0, 0,
                s * 0.349f, inv + s * 0.686f, s * 0.168f, 0, 0,
                s * 0.272f, s * 0.534f, inv + s * 0.131f, 0, 0,
                0, 0, 0, 1, 0
            });
            cm.postConcat(sep);
        }
        paint.setColorFilter(new ColorMatrixColorFilter(cm));
        canvas.drawBitmap(src, 0, 0, paint);
        if (f.vignette > 0f) {
            Paint vp = new Paint();
            int alpha = Math.min(230, Math.round(f.vignette * 255f));
            vp.setShader(new RadialGradient(
                w / 2f, h / 2f, Math.max(w, h) * (f.fisheye ? 0.56f : 0.72f),
                new int[]{0x00000000, Color.argb(alpha, 0, 0, 0)},
                new float[]{f.fisheye ? 0.55f : 0.4f, 1f},
                Shader.TileMode.CLAMP
            ));
            canvas.drawRect(0, 0, w, h, vp);
        }
        return out;
    }

    private static void drawRounded(Canvas canvas, Bitmap src, RectF dst, float radius) {
        int save = canvas.save();
        Path path = new Path();
        path.addRoundRect(dst, radius, radius, Path.Direction.CW);
        canvas.clipPath(path);
        float scale = Math.max(dst.width() / src.getWidth(), dst.height() / src.getHeight());
        float dw = src.getWidth() * scale, dh = src.getHeight() * scale;
        RectF draw = new RectF(dst.centerX() - dw / 2f, dst.centerY() - dh / 2f, dst.centerX() + dw / 2f, dst.centerY() + dh / 2f);
        canvas.drawBitmap(src, null, draw, new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG));
        canvas.restoreToCount(save);
    }

    static Bitmap composeDual(Bitmap main, Bitmap pip, boolean topLeft) {
        int size = 1080;
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        drawRounded(canvas, main, new RectF(0, 0, size, size), 0);
        float pSize = 320f, margin = 46f;
        float x = topLeft ? margin : size - margin - pSize;
        RectF border = new RectF(x - 8, margin - 8, x + pSize + 8, margin + pSize + 8);
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
        bp.setColor(0xf5ffffff);
        canvas.drawRoundRect(border, 52, 52, bp);
        drawRounded(canvas, pip, new RectF(x, margin, x + pSize, margin + pSize), 44);
        return out;
    }

    static Bitmap composeBooth(Booth b, Bitmap[] shots) {
        int size = 1080;
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint bg = new Paint();
        bg.setShader(new LinearGradient(0, 0, size, size, b.bg1, b.bg2, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, size, size, bg);
        RectF[] rects;
        if (b.slots == 4) {
            float pad = 54, gap = 24, bot = 96, cw = (size - pad * 2 - gap) / 2f, ch = (size - pad - bot - gap) / 2f;
            rects = new RectF[]{
                new RectF(pad, pad, pad + cw, pad + ch),
                new RectF(pad + cw + gap, pad, pad + cw * 2 + gap, pad + ch),
                new RectF(pad, pad + ch + gap, pad + cw, pad + ch * 2 + gap),
                new RectF(pad + cw + gap, pad + ch + gap, pad + cw * 2 + gap, pad + ch * 2 + gap)
            };
        } else if (b.slots == 3) {
            float pad = 54, gap = 24, bot = 96, cw = (size - pad * 2 - gap) / 2f, ch = (size - pad - bot - gap) / 2f;
            rects = new RectF[]{
                new RectF(pad, pad, pad + cw, pad + ch),
                new RectF(pad + cw + gap, pad, pad + cw * 2 + gap, pad + ch),
                new RectF(pad, pad + ch + gap, size - pad, pad + ch * 2 + gap)
            };
        } else if (b.slots == 2) {
            float pad = 52, gap = 24, bot = 110, cw = (size - pad * 2 - gap) / 2f, ch = size - pad - bot - 40;
            rects = new RectF[]{
                new RectF(pad, pad + 20, pad + cw, pad + 20 + ch),
                new RectF(pad + cw + gap, pad + 20, pad + cw * 2 + gap, pad + 20 + ch)
            };
        } else {
            float pad = 72, bot = 132;
            rects = new RectF[]{new RectF(pad, pad, size - pad, size - bot)};
        }
        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setColor(b.border);
        for (int i = 0; i < rects.length; i++) {
            RectF r = rects[i];
            canvas.drawRoundRect(new RectF(r.left - 5, r.top - 5, r.right + 5, r.bottom + 5), 34, 34, borderPaint);
            drawRounded(canvas, shots[Math.min(i, shots.length - 1)], r, 30);
        }
        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp.setColor(b.border);
        tp.setTextSize(30f);
        tp.setTypeface(Typeface.DEFAULT_BOLD);
        tp.setTextAlign(Paint.Align.CENTER);
        canvas.drawText(b.badge + "  " + b.label + "  ·  SONA", size / 2f, size - 36f, tp);
        return out;
    }

    static final class StreakInfo {
        final int current, best, totalDays;
        final boolean postedToday, atRisk;
        final boolean[] weekDays;
        StreakInfo(int current, int best, boolean postedToday, boolean atRisk, boolean[] weekDays, int totalDays) {
            this.current = current; this.best = best; this.postedToday = postedToday;
            this.atRisk = atRisk; this.weekDays = weekDays; this.totalDays = totalDays;
        }
    }

    static long parseMillis(String raw) {
        if (raw == null || raw.isEmpty()) return 0;
        try {
            if (raw.contains("T")) return java.time.Instant.parse(raw).toEpochMilli();
            long v = Long.parseLong(raw);
            return v < 100000000000L ? v * 1000L : v;
        } catch (Exception e) { return 0; }
    }

    static StreakInfo computeStreak(java.util.List<org.json.JSONObject> moments, String authorId) {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0); cal.set(java.util.Calendar.MINUTE, 0);
        cal.set(java.util.Calendar.SECOND, 0); cal.set(java.util.Calendar.MILLISECOND, 0);
        long today = cal.getTimeInMillis();
        java.util.TreeSet<Long> days = new java.util.TreeSet<>();
        for (org.json.JSONObject m : moments) {
            String u = MainActivity.uid(m);
            if (!authorId.equals(u)) continue;
            long ms = parseMillis(m.optString("date", ""));
            if (ms <= 0) continue;
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.setTimeInMillis(ms);
            c.set(java.util.Calendar.HOUR_OF_DAY, 0); c.set(java.util.Calendar.MINUTE, 0);
            c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
            days.add(c.getTimeInMillis());
        }
        boolean postedToday = days.contains(today);
        long yesterday = today - 86400000L;
        int current = 0;
        long cursor = postedToday ? today : (days.contains(yesterday) ? yesterday : -1);
        while (cursor > 0 && days.contains(cursor)) {
            current++;
            cursor -= 86400000L;
        }
        boolean atRisk = !postedToday && current > 0;
        int best = 0, run = 0;
        long prev = -1;
        for (long d : days) {
            if (prev > 0 && Math.round((d - prev) / 86400000.0) == 1) run++;
            else run = 1;
            if (run > best) best = run;
            prev = d;
        }
        int wd = cal.get(java.util.Calendar.DAY_OF_WEEK); // 1=Sun, 2=Mon..7=Sat
        long monday = today - ((wd + 5) % 7) * 86400000L;
        boolean[] week = new boolean[7];
        for (int i = 0; i < 7; i++) week[i] = days.contains(monday + i * 86400000L);
        return new StreakInfo(current, best, postedToday, atRisk, week, days.size());
    }
}
