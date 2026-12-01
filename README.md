# luau-code-search

ค้นโค้ด Luau ในโปรเจกต์ Roblox ตามความหมาย ใช้เป็น skill ของ AI agent (Claude Code, Codex, OpenCode, Gemini CLI, Cursor, Hermes)
ถามได้ทั้งไทยและอังกฤษ เช่น "ผู้เล่นได้เงินจากตรงไหน" แล้วจะเจอ `AwardCurrency` ถึงในโค้ดจะไม่มีคำว่า "เงิน" เลย

## ติดตั้ง

1. ขอ API key (ขึ้นต้นด้วย `gx-`) จากคนที่ให้ลิงก์นี้มา
2. ส่งข้อความนี้ให้ agent ของคุณ:

   > ติดตั้ง skill จาก https://github.com/Gaxia-XP/luau-code-search ตามไฟล์ INSTALL.md แล้วตั้งค่า key ของผมคือ gx-...

agent จะ clone ไว้ที่ `~/.agents/skills/luau-code-search` แล้วลิงก์เข้าโฟลเดอร์ skills ของทุก agent ในเครื่อง ตั้งค่า key และทดสอบให้เอง

ต้องมี Node.js 18 ขึ้นไป

## ใช้งาน

ไม่ต้องสั่งอะไรเป็นพิเศษ ถาม agent ตามปกติ เช่น "ระบบเกิดใหม่ของผู้เล่นอยู่ไฟล์ไหน" agent จะเลือกใช้ skill นี้เองเมื่อไม่รู้ชื่อที่จะ grep

ใช้เองจาก terminal ก็ได้:

```bash
node scripts/code-search.mjs search ./my-game "where is damage applied"
```

## ต้องมีครบ 4 อย่าง

ใช้ได้เฉพาะโปรเจกต์ที่มีครบทั้งหมดนี้ ถ้าขาดตัวไหน สคริปต์จะไม่ยอมค้น และจะบอกวิธีแก้ให้

- **Rojo 7.7+**: โค้ดต้องเป็นไฟล์ `.luau` ในเครื่อง ไม่ใช่อยู่แค่ใน Studio เกมเดิมแปลงได้ด้วย `rojo syncback` (ดู SKILL.md)
- **git**: เก็บประวัติและย้อนกลับได้ทุกครั้งที่ agent แก้โค้ด
- **[codegraph](https://www.npmjs.com/package/@colbymchenry/codegraph)**: ดูว่าใครเรียกใคร และแก้แล้วกระทบอะไร (RemoteEvent ข้ามฝั่ง client/server ยังต้อง grep ชื่อ Remote)
- **luau-code-search**: หาว่าโค้ดอยู่ตรงไหนตามความหมาย

ใน repo นี้มี skill **roblox-project-setup** มาด้วย ใช้ติดตั้งเครื่องมือทั้งหมด แปลงเกมเดิมจาก Studio เป็นโปรเจกต์ Rojo (`rojo syncback`) ตั้ง git และ codegraph แล้ว sync กับ Studio ให้พร้อมเริ่มงาน สั่ง agent ได้เลยว่า "setup โปรเจกต์ Roblox นี้ให้พร้อมทำงาน" ปลั๊กอิน Rojo ที่ติดตั้งให้เป็นรุ่นเพิ่ม agent control: agent ที่มี Studio MCP สั่ง connect/disconnect ได้เอง ไม่ต้องกดปุ่ม และ place ที่ publish แล้วต่อเองได้เมื่อใส่ `servePlaceIds`

ตอนติดตั้ง agent จะเช็กและถามก่อนลงตัวที่ขาด เช็กโปรเจกต์ได้ด้วย `node scripts/code-search.mjs check <โฟลเดอร์โปรเจกต์>`

## ข้อควรรู้

- ชิ้นโค้ดจะถูกส่งไปแปลงเป็น vector ที่เซิร์ฟเวอร์ `ai.gaxia-studio.com` เซิร์ฟเวอร์เก็บแค่จำนวนครั้งที่เรียก ไม่เก็บโค้ด ส่วน index เก็บไว้ในเครื่องคุณที่ `~/.luau-code-search/`
- ค้นครั้งแรกจะช้า เพราะต้องแปลงโค้ดทุกไฟล์ ครั้งต่อไปจะทำเฉพาะไฟล์ที่เปลี่ยน
- จำกัด 60 ครั้งต่อนาทีต่อ key ถ้าเกิน สคริปต์จะรอแล้วทำต่อเอง
- เซิร์ฟเวอร์รันบนเครื่องส่วนตัว อาจปิดอยู่บางเวลา ช่วงนั้นให้ใช้ grep แทน
- อัปเดต: สคริปต์เช็กเวอร์ชันใหม่วันละครั้ง ถ้ามีจะแจ้ง แล้ว agent จะถามคุณก่อนอัปเดตทุกครั้ง ไม่อัปเดตเอง สั่งเองได้ด้วย `node scripts/code-search.mjs update`
