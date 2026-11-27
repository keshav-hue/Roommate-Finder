import { useParams } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { getSocket } from "../socket";

const Chat = () => {
  const { userId } = useParams();

  const token = localStorage.getItem("token");

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [peerTyping, setPeerTyping] = useState(false);

  const typingTimeoutRef = useRef(null);

  /* ✅ Chat history — loaded once via REST */
  useEffect(() => {
    const loadChat = async () => {
      const res = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/chat/${userId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();
      setMessages(data);
    };

    loadChat();
  }, [userId, token]);

  /* ✅ Real-time layer — join room, receive messages, typing */
  useEffect(() => {
    const socket = getSocket();

    if (!socket) return;

    const join = () => socket.emit("join_chat", { otherUserId: userId });

    join();

    // Re-join after any reconnect (rooms are per-connection)
    socket.on("connect", join);

    const onReceiveMessage = (msg) => {
      // Only messages of THIS conversation, no duplicates
      const inThisChat =
        msg.sender === userId || msg.receiver === userId;

      if (!inThisChat) return;

      setMessages((prev) =>
        prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]
      );

      setPeerTyping(false);
    };

    const onTyping = ({ userId: typingUserId, isTyping }) => {
      if (typingUserId === userId) {
        setPeerTyping(isTyping);
      }
    };

    socket.on("receive_message", onReceiveMessage);
    socket.on("typing", onTyping);

    return () => {
      socket.off("connect", join);
      socket.off("receive_message", onReceiveMessage);
      socket.off("typing", onTyping);
    };
  }, [userId]);

  /* ✅ Typing indicator (debounced stop signal) */
  const handleTyping = () => {
    const socket = getSocket();

    if (!socket) return;

    socket.emit("typing", { receiverId: userId, isTyping: true });

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("typing", { receiverId: userId, isTyping: false });
    }, 1000);
  };

  /* ✅ Send via Socket.IO — server persists, then the room echoes */
  const sendMessage = (e) => {
    e.preventDefault();

    if (!text.trim()) return;

    const socket = getSocket();

    if (!socket) return;

    socket.emit(
      "send_message",
      { receiverId: userId, text },
      (response) => {
        if (!response?.ok) {
          console.error("Message failed:", response?.error);
        }
      }
    );

    setText("");
    setPeerTyping(false);
  };

  return (
    <div className="max-w-3xl mx-auto mt-10 p-5">
      <h1 className="text-2xl font-bold mb-5">
        💬 Chat
        {peerTyping && (
          <span className="text-sm font-normal text-gray-500 ml-3">
            typing…
          </span>
        )}
      </h1>

      {/* Messages */}
      <div className="h-[400px] border rounded-lg p-4 overflow-y-auto bg-gray-50">
        {messages.map((msg) => (
          <div
            key={msg._id}
            className={`mb-3 flex ${
              String(msg.sender) === userId
                ? "justify-start"
                : "justify-end"
            }`}
          >
            <p className="px-4 py-2 rounded-lg bg-black text-white max-w-xs">
              {msg.text}
            </p>
          </div>
        ))}

        {peerTyping && (
          <div className="mb-3 flex justify-start">
            <p className="px-4 py-2 rounded-lg bg-gray-300 text-gray-700 text-sm">
              typing…
            </p>
          </div>
        )}
      </div>

      {/* Input */}
      <form onSubmit={sendMessage} className="flex gap-2 mt-4">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            handleTyping();
          }}
          placeholder="Type message..."
          className="flex-1 border px-3 py-2 rounded-lg"
        />

        <button
          type="submit"
          className="bg-green-600 text-white px-5 rounded-lg"
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default Chat;
