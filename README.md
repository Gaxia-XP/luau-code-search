# luau-code-search

ค้นโค้ด Luau ในโปรเจกต์ Roblox ตามความหมาย ใช้เป็น skill ของ AI agent (Claude Code, Codex, OpenCode, Gemini CLI, Cursor, Hermes)
ถามได้ทั้งไทยและอังกฤษ เช่น "ผู้เล่นได้เงินจากตรงไหน" แล้วจะเจอ `AwardCurrency` ถึงในโค้ดจะไม่มีคำว่า "เงิน" เลย

## ติดตั้ง

1. ขอ API key (ขึ้นต้นด้วย `gx-`) จากคนที่ให้ลิงก์นี้มา
2. ส่งข้อความนี้ให้ agent ของคุณ:

   > ติดตั้ง skill จาก https://github.com/Gaxia-XP/luau-code-search ตามไฟล์ INSTALL.md แล้วตั้งค่า key ของผมคือ gx-...

agent จะ clone ไว้ที่ `~/.agents/skills/luau-code-search` แล้วลิงก์เข้าโฟลเดอร์ skills ของทุก agent ในเครื่อง ตั้งค่า key และทดสอบให้เอง

ต้องมี Node.js 18 ขึ้นไป โปรเจกต์ต้องมีไฟล์ `.luau`/`.lua` อยู่บนดิสก์ เช่น โปรเจกต์ที่ใช้ Rojo

## ใช้งาน

ไม่ต้องสั่งอะไรเป็นพิเศษ ถาม agent ตามปกติ เช่น "ระบบเกิดใหม่ของผู้เล่นอยู่ไฟล์ไหน" agent จะเลือกใช้ skill นี้เองเมื่อไม่รู้ชื่อที่จะ grep

ใช้เองจาก terminal ก็ได้:

```bash
node scripts/code-search.mjs search ./my-game "where is damage applied"
```

## แนะนำให้ใช้คู่กับ codegraph

skill นี้หาว่าโค้ดอยู่ตรงไหน ส่วน [codegraph](https://www.npmjs.com/package/@colbymchenry/codegraph) บอกว่าใครเรียกใคร และถ้าแก้ฟังก์ชันนี้จะกระทบอะไรบ้าง ฟรีและรันในเครื่องทั้งหมด ตอนติดตั้ง agent จะถามก่อนว่าจะลงด้วยไหม หรือจะลงเองก็ได้: `npm install -g @colbymchenry/codegraph`

ข้อจำกัด: RemoteEvent ข้ามฝั่ง client/server ไม่ขึ้นในกราฟ ต้อง grep ชื่อ Remote

## ข้อควรรู้

- ชิ้นโค้ดจะถูกส่งไปแปลงเป็น vector ที่เซิร์ฟเวอร์ `ai.gaxia-studio.com` เซิร์ฟเวอร์เก็บแค่จำนวนครั้งที่เรียก ไม่เก็บโค้ด ส่วน index เก็บไว้ในเครื่องคุณที่ `~/.luau-code-search/`
- ค้นครั้งแรกจะช้า เพราะต้องแปลงโค้ดทุกไฟล์ ครั้งต่อไปจะทำเฉพาะไฟล์ที่เปลี่ยน
- จำกัด 60 ครั้งต่อนาทีต่อ key ถ้าเกิน สคริปต์จะรอแล้วทำต่อเอง
- เซิร์ฟเวอร์รันบนเครื่องส่วนตัว อาจปิดอยู่บางเวลา ช่วงนั้นให้ใช้ grep แทน
- อัปเดต: สคริปต์เช็กเวอร์ชันใหม่วันละครั้ง ถ้ามีจะแจ้ง แล้ว agent จะถามคุณก่อนอัปเดตทุกครั้ง ไม่อัปเดตเอง สั่งเองได้ด้วย `node scripts/code-search.mjs update`
