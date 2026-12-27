import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import {
  Send,
  Search,
  MessageSquare,
  ArrowLeft,
  Check,
  CheckCheck,
  Paperclip,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/contexts';
import { useSocket } from '../context/contexts';
import { getConversations, getMessages, sendMessage } from '../services/messageService';
import { getUsers, getUserById } from '../services/userService';
import PageHeader from '../components/ui/PageHeader';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ErrorState from '../components/ui/ErrorState';
import { SkeletonCard } from '../components/ui/Skeleton';

const MESSAGES_PER_PAGE = 50;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const mergeUniqueMessages = (older, current) => {
  const seen = new Set();
  const merged = [];
  for (const msg of [...older, ...current]) {
    const key = msg?._id ? String(msg._id) : null;
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    merged.push(msg);
  }
  return merged;
};

export default function MessagesPage() {
  const { user } = useAuth();
  const { socket, onlineUsers, reconnecting } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const [conversations, setConversations] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [typing, setTyping] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewImage, setPreviewImage] = useState(null);

  // New Chat Modal state
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const skipAutoScrollRef = useRef(false);

  const currentUserId = user?.id || user?._id;
  const targetUserId = searchParams.get('userId');

  const loadConversations = useCallback(async () => {
    try {
      const { data } = await getConversations();
      const fresh = data.conversations || [];
      setConversations((prev) => {
        const freshUserIds = new Set(fresh.map((c) => c.user?._id?.toString()));
        const placeholders = prev.filter((c) => c.isNew && !freshUserIds.has(c.user?._id?.toString()));
        return [...placeholders, ...fresh];
      });
      setError('');
    } catch (err) {
      console.error('Failed to refresh conversations:', err);
      setError('Unable to load conversations. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const selectChat = useCallback(
    async (chatUser) => {
      if (!chatUser || !chatUser._id) return;
      setActiveChat(chatUser);
      setTyping(false);
      setPage(1);
      setHasMore(false);
      skipAutoScrollRef.current = false;
      try {
        const { data } = await getMessages(chatUser._id, { page: 1, limit: MESSAGES_PER_PAGE });
        const fetched = data.messages || [];
        setMessages(mergeUniqueMessages([], fetched));
        setHasMore(Boolean(data.hasMore));
        if (socket && socket.connected && currentUserId) {
          const conversationId = [currentUserId, chatUser._id].sort().join('_');
          socket.emit('markRead', { conversationId });
        }
        loadConversations();
      } catch (err) {
        console.error('Failed to load messages', err);
        toast.error(err.response?.data?.message || 'Failed to load messages');
      }
    },
    [socket, currentUserId, loadConversations]
  );

  const loadOlderMessages = async () => {
    if (!activeChat?._id || !hasMore || loadingOlder) return;
    const container = messagesContainerRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    const nextPage = page + 1;

    setLoadingOlder(true);
    skipAutoScrollRef.current = true;
    try {
      const { data } = await getMessages(activeChat._id, { page: nextPage, limit: MESSAGES_PER_PAGE });
      const older = data.messages || [];
      setMessages((prev) => mergeUniqueMessages(older, prev));
      setPage(nextPage);
      setHasMore(Boolean(data.hasMore));

      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      console.error('Failed to load older messages', err);
      toast.error('Failed to load older messages');
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await getConversations();
        if (cancelled) return;
        const loadedConversations = data.conversations || [];
        setConversations(loadedConversations);

        if (targetUserId) {
          if (!OBJECT_ID_REGEX.test(targetUserId)) {
            toast.error('Invalid user link');
            setSearchParams({}, { replace: true });
            return;
          }

          const existingConv = loadedConversations.find(
            (c) => c.user?._id?.toString() === targetUserId.toString()
          );

          if (existingConv && existingConv.user) {
            selectChat(existingConv.user);
          } else {
            let recipient = location.state?.recipient;
            if (!recipient || recipient._id?.toString() !== targetUserId.toString()) {
              try {
                const userRes = await getUserById(targetUserId);
                recipient = userRes.data.user;
              } catch (e) {
                console.error('Error fetching recipient user:', e);
                toast.error(e.response?.data?.message || 'Could not find that user');
                return;
              }
            }

            if (cancelled || !recipient) return;

            const newConvPlaceholder = {
              conversationId: [currentUserId, recipient._id].sort().join('_'),
              user: recipient,
              lastMessage: 'Start a conversation',
              lastMessageAt: new Date().toISOString(),
              unreadCount: 0,
              isNew: true,
            };

            setConversations([
              newConvPlaceholder,
              ...loadedConversations.filter((c) => c.user?._id?.toString() !== recipient._id?.toString()),
            ]);
            selectChat(recipient);
          }
        } else if (loadedConversations.length > 0 && window.innerWidth >= 768) {
          selectChat(loadedConversations[0].user);
        }
      } catch (err) {
        console.error('Failed to load conversations:', err);
        if (!cancelled) {
          setError(err.response?.data?.message || 'Unable to load conversations. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
    // Intentionally re-run when targetUserId changes from navigation/query links
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetUserId]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewMessage = (msg) => {
      const senderId = (msg.sender?._id || msg.sender)?.toString();
      const receiverId = (msg.receiver?._id || msg.receiver)?.toString();
      const activeId = activeChat?._id?.toString();

      if (activeId && (senderId === activeId || receiverId === activeId)) {
        skipAutoScrollRef.current = false;
        setMessages((prev) => mergeUniqueMessages(prev, [msg]));
      }
      loadConversations();
    };

    const handleMessageError = ({ error: msgErr }) => {
      toast.error(msgErr || 'Failed to send message');
    };

    const handleUserTyping = ({ from }) => {
      if (activeChat && from?.toString() === activeChat._id?.toString()) setTyping(true);
    };

    const handleUserStopTyping = ({ from }) => {
      if (activeChat && from?.toString() === activeChat._id?.toString()) setTyping(false);
    };

    socket.on('newMessage', handleNewMessage);
    socket.on('messageError', handleMessageError);
    socket.on('userTyping', handleUserTyping);
    socket.on('userStopTyping', handleUserStopTyping);

    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('messageError', handleMessageError);
      socket.off('userTyping', handleUserTyping);
      socket.off('userStopTyping', handleUserStopTyping);
    };
  }, [socket, activeChat, loadConversations]);

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  useEffect(() => {
    if (!showNewChatModal) return undefined;
    const delayDebounce = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const { data } = await getUsers({ search: userSearchQuery.trim(), limit: 12 });
        setUserSearchResults(data.users || []);
      } catch (err) {
        console.error('Failed to search users:', err);
      } finally {
        setSearchingUsers(false);
      }
    }, 200);

    return () => clearTimeout(delayDebounce);
  }, [userSearchQuery, showNewChatModal]);

  const handleStartChatWithUser = (targetUser) => {
    setShowNewChatModal(false);
    setUserSearchQuery('');

    const existing = conversations.find(
      (c) => c.user?._id?.toString() === targetUser._id?.toString()
    );
    if (!existing) {
      const placeholder = {
        conversationId: [currentUserId, targetUser._id].sort().join('_'),
        user: targetUser,
        lastMessage: 'Start a conversation',
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        isNew: true,
      };
      setConversations([placeholder, ...conversations]);
    }

    setSearchParams({ userId: targetUser._id });
    selectChat(targetUser);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const content = newMessage.trim();
    if (!content || !activeChat) return;

    const payload = {
      receiver: activeChat._id,
      content,
    };

    if (socket && socket.connected) {
      socket.emit('stopTyping', { to: activeChat._id });
      socket.emit('sendMessage', payload);
      setNewMessage('');
    } else {
      try {
        const { data } = await sendMessage(payload);
        setMessages((prev) => mergeUniqueMessages(prev, [data.message]));
        setNewMessage('');
        loadConversations();
      } catch (err) {
        console.error('Failed to send message via REST', err);
        toast.error(err.response?.data?.message || err.message || 'Failed to send message');
      }
    }
  };

  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    if (socket && socket.connected && activeChat) {
      socket.emit('typing', { to: activeChat._id });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stopTyping', { to: activeChat._id });
      }, 1500);
    }
  };

  const formatTime = (date) => {
    if (!date) return '';
    return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const filteredConversations = conversations.filter((c) =>
    c.user?.name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Messages"
        subtitle="Direct conversations with your connections and mentors."
        className="hidden sm:flex mb-2"
        action={
          reconnecting ? (
            <span className="text-xs font-medium text-status-warning bg-status-warning-bg px-2.5 py-1 rounded-md">
              Reconnecting…
            </span>
          ) : null
        }
      />

      {error && (
        <ErrorState
          title="Could not load messages"
          message={error}
          onRetry={() => {
            setLoading(true);
            loadConversations();
          }}
        />
      )}

      {/* Split Panel matching Stitch */}
      <div
        className="bg-white border border-outline-variant rounded-xl overflow-hidden flex flex-col md:flex-row"
        style={{ height: 'calc(100vh - 12rem)', minHeight: '460px' }}
      >
        {/* Left Thread List */}
        <div
          className={`w-full md:w-80 border-r border-outline-variant flex flex-col shrink-0 bg-white ${
            activeChat ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-outline-variant flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                size={15}
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search conversations"
                placeholder="Search conversations"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-field pl-9 py-2 bg-surface-low"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setUserSearchQuery('');
                setShowNewChatModal(true);
              }}
              title="Start a new conversation"
              aria-label="Start a new conversation"
              className="px-2.5 py-2 shrink-0"
            >
              <UserPlus size={16} aria-hidden="true" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="p-3 space-y-3">
                {[...Array(4)].map((_, i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-10 h-10 rounded-full bg-beige flex items-center justify-center mx-auto mb-3">
                  <MessageSquare size={18} className="text-on-surface-variant" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-charcoal">
                  {searchQuery ? 'No matching conversations' : 'No conversations yet'}
                </p>
                <p className="text-xs text-on-surface-variant mt-1 mb-4">
                  {searchQuery
                    ? 'Try searching registered members to start a new chat.'
                    : 'Accepted connections and direct chats will appear here.'}
                </p>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setUserSearchQuery(searchQuery);
                    setShowNewChatModal(true);
                  }}
                >
                  <UserPlus size={14} aria-hidden="true" /> Start conversation
                </Button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = activeChat?._id === conv.user?._id;
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => selectChat(conv.user)}
                    className={`w-full p-3.5 flex items-center gap-3 text-left border-b border-outline-variant/60 transition-colors ${
                      isSelected ? 'bg-sage-light/35' : 'hover:bg-surface-low'
                    }`}
                  >
                    <Avatar
                      src={conv.user?.avatar}
                      name={conv.user?.name}
                      size="md"
                      online={onlineUsers?.includes(conv.user?._id)}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm text-charcoal truncate">{conv.user?.name}</p>
                        <span className="text-[11px] text-on-surface-variant shrink-0">
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant truncate mt-0.5">
                        {conv.lastMessage || 'Start a conversation'}
                      </p>
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 bg-terracotta text-white text-[10px] font-semibold rounded-full flex items-center justify-center shrink-0">
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Conversation Pane */}
        <div className={`flex-1 flex flex-col bg-surface-low ${!activeChat ? 'hidden md:flex' : 'flex'}`}>
          {!activeChat ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-sm">
                <div className="w-12 h-12 rounded-full bg-beige flex items-center justify-center mx-auto mb-3">
                  <MessageSquare size={22} className="text-on-surface-variant" aria-hidden="true" />
                </div>
                <h3 className="text-base font-display font-semibold text-charcoal">
                  Select a conversation
                </h3>
                <p className="text-sm text-on-surface-variant mt-1 mb-5">
                  Once you connect with alumni or students, you can start a real-time conversation here.
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    setUserSearchQuery('');
                    setShowNewChatModal(true);
                  }}
                >
                  <UserPlus size={14} aria-hidden="true" /> Start a conversation
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3 bg-white border-b border-outline-variant flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveChat(null)}
                    aria-label="Back to conversations"
                    className="md:hidden p-1.5 -ml-1 rounded-lg text-on-surface-variant hover:text-charcoal hover:bg-surface-low"
                  >
                    <ArrowLeft size={18} aria-hidden="true" />
                  </button>
                  <Avatar
                    src={activeChat.avatar}
                    name={activeChat.name}
                    size="md"
                    online={onlineUsers?.includes(activeChat._id)}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-charcoal truncate">{activeChat.name}</p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {typing ? (
                        <span className="text-sage-dark font-medium">Typing…</span>
                      ) : onlineUsers?.includes(activeChat._id) ? (
                        <span className="text-status-success font-medium">Online</span>
                      ) : (
                        activeChat.headline || 'Offline'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Messages Area */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3">
                {hasMore && messages.length > 0 && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={loadOlderMessages}
                      disabled={loadingOlder}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-outline-variant text-sage-dark hover:border-sage transition-colors disabled:opacity-50"
                    >
                      {loadingOlder ? 'Loading older messages…' : 'Load older messages'}
                    </button>
                  </div>
                )}

                {messages.length === 0 ? (
                  <div className="text-center py-16 text-on-surface-variant text-xs">
                    <p className="text-sm font-medium text-charcoal mb-1">
                      Start of conversation with {activeChat.name}
                    </p>
                    <p>Send a message below to begin the conversation.</p>
                  </div>
                ) : (
                  messages.map((msg, i) => {
                    const senderId = (msg.sender?._id || msg.sender)?.toString();
                    const isMine = senderId === currentUserId?.toString();
                    return (
                      <div key={msg._id || i} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] sm:max-w-[70%] px-4 py-2.5 rounded-xl ${
                            isMine
                              ? 'bg-sage-dark text-white rounded-br-sm'
                              : 'bg-white text-charcoal border border-outline-variant rounded-bl-sm'
                          }`}
                        >
                          {msg.attachment?.url && (
                            <div className="mb-2">
                              {msg.attachment.fileType?.startsWith('image/') && (
                                <img
                                  src={msg.attachment.url}
                                  alt={msg.attachment.fileName || 'Attachment'}
                                  className="max-h-60 w-auto rounded-lg object-cover cursor-pointer"
                                  onClick={() => setPreviewImage(msg.attachment.url)}
                                />
                              )}
                            </div>
                          )}

                          {msg.content && <p className="text-sm leading-relaxed break-words">{msg.content}</p>}

                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${
                              isMine ? 'text-white/75' : 'text-on-surface-variant'
                            }`}
                          >
                            <span>{msg.createdAt ? formatTime(msg.createdAt) : ''}</span>
                            {isMine &&
                              (msg.read ? (
                                <CheckCheck size={12} aria-label="Read" />
                              ) : (
                                <Check size={12} aria-label="Sent" />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {typing && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-outline-variant px-3 py-1.5 rounded-lg text-xs text-on-surface-variant">
                      {activeChat.name} is typing…
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 bg-white border-t border-outline-variant flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() =>
                    toast('File attachments are temporarily disabled until secure cloud storage is configured.')
                  }
                  className="p-2 rounded-lg text-on-surface-variant hover:text-charcoal hover:bg-surface-low transition-colors shrink-0"
                  title="File attachments temporarily disabled"
                  aria-label="File attachments temporarily disabled"
                >
                  <Paperclip size={18} aria-hidden="true" />
                </button>

                <input
                  type="text"
                  aria-label="Write a message"
                  placeholder="Write a message"
                  value={newMessage}
                  onChange={handleTyping}
                  className="input-field flex-1 bg-surface-low"
                />

                <Button type="submit" disabled={!newMessage.trim()} size="md" className="shrink-0">
                  <Send size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </Button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-charcoal/85 flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            aria-label="Close preview"
            className="absolute top-5 right-5 text-white p-2 rounded-lg bg-charcoal/60 hover:bg-charcoal"
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={previewImage}
            alt="Full view"
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Start New Conversation Modal */}
      <Modal
        isOpen={showNewChatModal}
        onClose={() => setShowNewChatModal(false)}
        title="Start a conversation"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
              size={16}
              aria-hidden="true"
            />
            <input
              type="text"
              autoFocus
              aria-label="Search members"
              placeholder="Search members by name, department, or skills"
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              className="input-field pl-9"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2">
            {searchingUsers ? (
              <p className="py-8 text-center text-xs text-on-surface-variant">Searching members…</p>
            ) : userSearchResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-on-surface-variant">
                <Users size={28} className="mx-auto mb-2 text-outline-variant" aria-hidden="true" />
                No members found.
              </div>
            ) : (
              userSearchResults.map((u) => (
                <button
                  key={u._id}
                  type="button"
                  onClick={() => handleStartChatWithUser(u)}
                  className="w-full p-3 rounded-lg flex items-center justify-between gap-3 text-left border border-transparent hover:border-outline-variant hover:bg-surface-low transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={u.avatar} name={u.name} size="md" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-charcoal truncate">{u.name}</p>
                      <p className="text-xs text-on-surface-variant truncate">
                        {u.headline || u.company || u.course || u.role}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-sage-dark shrink-0">Message</span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
