// backend/routes/message.js
const express = require("express");
const router = express.Router();
const messageController = require("../controllers/messageController.js");
const { protect } = require("../middleware/auth");
const chatUpload = require("../middleware/chatUpload");

// GET  /api/messages/conversations — Toutes les conversations (privées + groupes)
router.get("/conversations", protect, messageController.getConversations);

// GET  /api/messages/contacts — Liste des contacts
router.get("/contacts", protect, messageController.getContacts);

// GET  /api/messages/group/:groupId/members — ✅ NOUVEAU : tous les membres d'un groupe
// (déclaré AVANT /group/:groupId pour éviter les conflits de routing)
router.get("/group/:groupId/members", protect, messageController.getGroupMembers);

// GET  /api/messages/group/:groupId — Messages d'un groupe
router.get("/group/:groupId", protect, messageController.getGroupMessages);

// POST /api/messages/group/send — Envoyer dans un groupe
router.post("/group/send", protect, messageController.sendGroupMessage);

// POST /api/messages/upload — ✅ NOUVEAU : Uploader une pièce jointe (Image/PDF)
router.post("/upload", protect, chatUpload.single('file'), messageController.uploadChatFile);

// POST /api/messages/send — Envoyer un message privé
router.post("/send", protect, messageController.sendMessage);

// GET  /api/messages/:userId — Messages privés avec un utilisateur
router.get("/:userId", protect, messageController.getMessages);

// POST /api/messages/:userId/archive — Archiver une conversation
router.post("/:userId/archive", protect, messageController.archiveConversation);

// DELETE /api/messages/group/:groupId/leave — Quitter un groupe
router.delete("/group/:groupId/leave", protect, messageController.leaveGroup);

module.exports = router;