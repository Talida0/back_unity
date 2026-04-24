const bcrypt = require('bcryptjs');

async function test() {
    try {
        await bcrypt.compare("string", undefined);
    } catch(e) {
        console.log("With undefined:", e.message);
    }
    try {
        await bcrypt.compare("string", null);
    } catch(e) {
        console.log("With null:", e.message);
    }
}
test();
