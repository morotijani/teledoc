import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Modal,
  SafeAreaView,
  Image,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as DocumentPicker from 'expo-document-picker';
import { MaterialIcons } from '@expo/vector-icons';
import io, { Socket } from 'socket.io-client';
import { apiClient, API_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { COLORS, FONTS, RADIUS } from '../../theme/theme';

const formatTime = (iso?: string | null) => {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatDuration = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const isImageUrl = (url: string) => /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url);

const resolveFileUrl = (rawUrl: string) => {
  const baseServer = API_URL.replace('/api/v1', '');
  return rawUrl.replace(/http:\/\/localhost:\d+/, baseServer);
};

function buildWebRtcRoomHtml(localName: string, remoteName: string, channelId: string) {
  const safeLocal = JSON.stringify(localName || 'You');
  const safeRemote = JSON.stringify(remoteName || 'Participant');
  const safeChannel = JSON.stringify(channelId || 'tele_room');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%;
    overflow: hidden;
    background: #0F172A;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #F8FAFC;
  }
  .stage {
    position: relative;
    width: 100%; height: 100%;
    background: radial-gradient(circle at 50% 35%, #1E293B 0%, #0F172A 75%);
    display: flex; align-items: center; justify-content: center;
  }
  #remoteVideo {
    position: absolute; inset: 0;
    width: 100%; height: 100%;
    object-fit: cover;
    background: #0F172A;
    display: none;
  }
  .waiting-overlay {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; align-items: center;
    text-align: center; padding: 24px;
  }
  .avatar {
    width: 96px; height: 96px; border-radius: 30px;
    background: rgba(13, 148, 136, 0.16);
    border: 2px solid #2DD4BF;
    display: flex; align-items: center; justify-content: center;
    font-size: 38px; font-weight: 800; color: #2DD4BF;
    margin-bottom: 14px;
    box-shadow: 0 0 0 12px rgba(45, 212, 191, 0.06);
  }
  .remote-name { font-size: 20px; font-weight: 700; color: #FFFFFF; }
  .status-pill {
    margin-top: 8px;
    padding: 5px 12px; border-radius: 999px;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.25);
    font-size: 12px; font-weight: 600; color: #94A3B8;
  }
  .channel-tag {
    margin-top: 6px; font-size: 11px; color: #64748B;
  }
  .pip {
    position: absolute; top: 14px; right: 14px; z-index: 5;
    width: 106px; height: 148px;
    border-radius: 16px; overflow: hidden;
    background: #1E293B;
    border: 2px solid rgba(255, 255, 255, 0.22);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
    display: flex; align-items: center; justify-content: center;
  }
  #localVideo {
    width: 100%; height: 100%;
    object-fit: cover;
    transform: scaleX(-1);
  }
  .pip-fallback {
    position: absolute; inset: 0;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    background: #1E293B; color: #94A3B8;
    font-size: 11px; font-weight: 600; gap: 6px;
  }
  .pip-circle {
    width: 38px; height: 38px; border-radius: 12px;
    background: #0D9488; color: #FFF;
    display: flex; align-items: center; justify-content: center;
    font-size: 16px; font-weight: 800;
  }
  .pip-badge {
    position: absolute; bottom: 6px; left: 6px; right: 6px;
    text-align: center; font-size: 10px; font-weight: 700;
    background: rgba(15, 23, 42, 0.72); color: #E2E8F0;
    padding: 2px 6px; border-radius: 8px;
  }
  .remote-label-live {
    position: absolute; bottom: 16px; left: 16px; z-index: 4;
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(255,255,255,0.14);
    padding: 6px 12px; border-radius: 999px;
    font-size: 12px; font-weight: 700; color: #FFF;
    display: none;
  }
</style>
</head>
<body>
  <div class="stage">
    <video id="remoteVideo" autoplay playsinline></video>

    <div class="waiting-overlay" id="waitingOverlay">
      <div class="avatar" id="remoteInitial"></div>
      <div class="remote-name" id="remoteNameEl"></div>
      <div class="status-pill" id="statusText">Starting camera & microphone...</div>
      <div class="channel-tag" id="channelTag"></div>
    </div>

    <div class="remote-label-live" id="remoteLiveLabel"></div>

    <div class="pip">
      <video id="localVideo" autoplay muted playsinline></video>
      <div class="pip-fallback" id="pipFallback">
        <div class="pip-circle" id="localInitial"></div>
        <span id="pipLabel">Camera</span>
      </div>
      <div class="pip-badge" id="pipBadge">You</div>
    </div>
  </div>

<script>
  const LOCAL_NAME = ${safeLocal};
  const REMOTE_NAME = ${safeRemote};
  const CHANNEL_ID = ${safeChannel};

  document.getElementById('remoteInitial').textContent = (REMOTE_NAME || 'P').charAt(0).toUpperCase();
  document.getElementById('remoteNameEl').textContent = REMOTE_NAME;
  document.getElementById('remoteLiveLabel').textContent = REMOTE_NAME;
  document.getElementById('localInitial').textContent = (LOCAL_NAME || 'Y').charAt(0).toUpperCase();
  document.getElementById('channelTag').textContent = 'Encrypted P2P Room · ' + CHANNEL_ID;

  const remoteVideo = document.getElementById('remoteVideo');
  const localVideo = document.getElementById('localVideo');
  const waitingOverlay = document.getElementById('waitingOverlay');
  const statusText = document.getElementById('statusText');
  const pipFallback = document.getElementById('pipFallback');
  const pipLabel = document.getElementById('pipLabel');
  const remoteLiveLabel = document.getElementById('remoteLiveLabel');

  let localStream = null;
  let pc = null;
  let pendingIce = [];
  let facingMode = 'user';
  let audioMuted = false;
  let videoEnabled = true;

  function postToRN(payload) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function setStatus(msg, state) {
    statusText.textContent = msg;
    postToRN({ type: 'status', message: msg, state: state || 'waiting' });
  }

  function createPeerConnection() {
    if (pc) {
      try { pc.close(); } catch (e) {}
    }
    pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
      ],
    });

    if (localStream) {
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        postToRN({ type: 'webrtc_ice_candidate', candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        remoteVideo.srcObject = event.streams[0];
        remoteVideo.style.display = 'block';
        waitingOverlay.style.display = 'none';
        remoteLiveLabel.style.display = 'block';
        setStatus('Live HD Video Connected', 'connected');
      }
    };

    pc.onconnectionstatechange = () => {
      if (!pc) return;
      if (pc.connectionState === 'connected') {
        setStatus('Encrypted Video Connected', 'connected');
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        remoteVideo.style.display = 'none';
        waitingOverlay.style.display = 'flex';
        remoteLiveLabel.style.display = 'none';
        setStatus('Reconnecting to ' + REMOTE_NAME + '...', 'waiting');
      }
    };

    return pc;
  }

  async function flushPendingIce() {
    while (pendingIce.length > 0 && pc && pc.remoteDescription) {
      const cand = pendingIce.shift();
      try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (e) {}
    }
  }

  async function startLocalMedia() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      pipFallback.style.display = 'flex';
      pipLabel.textContent = 'Audio Mode';
      setStatus('Waiting for ' + REMOTE_NAME + ' to join...', 'waiting');
      postToRN({ type: 'webrtc_join' });
      return;
    }

    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      localVideo.srcObject = localStream;
      pipFallback.style.display = 'none';
      setStatus('Waiting for ' + REMOTE_NAME + ' to join...', 'waiting');
    } catch (videoErr) {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        pipFallback.style.display = 'flex';
        pipLabel.textContent = 'Audio Only';
        setStatus('Audio ready · Waiting for ' + REMOTE_NAME + '...', 'waiting');
      } catch (audioErr) {
        pipFallback.style.display = 'flex';
        pipLabel.textContent = 'No Cam/Mic';
        setStatus('Camera/Mic permission needed · Waiting...', 'waiting');
      }
    }

    postToRN({ type: 'webrtc_join' });
  }

  window.onRemoteSignal = async function(signal) {
    try {
      if (signal.type === 'peer_ready') {
        setStatus(REMOTE_NAME + ' joined · Connecting video...', 'connecting');
        createPeerConnection();
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        postToRN({ type: 'webrtc_offer', sdp: offer });
      } else if (signal.type === 'offer') {
        setStatus('Incoming video stream from ' + REMOTE_NAME + '...', 'connecting');
        createPeerConnection();
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        await flushPendingIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        postToRN({ type: 'webrtc_answer', sdp: answer });
      } else if (signal.type === 'answer') {
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce();
        }
      } else if (signal.type === 'ice') {
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          pendingIce.push(signal.candidate);
        }
      } else if (signal.type === 'peer_left') {
        remoteVideo.style.display = 'none';
        remoteVideo.srcObject = null;
        waitingOverlay.style.display = 'flex';
        remoteLiveLabel.style.display = 'none';
        setStatus(REMOTE_NAME + ' left the room', 'waiting');
      }
    } catch (err) {
      setStatus('Negotiating media stream...', 'waiting');
    }
  };

  window.toggleAudio = function(muted) {
    audioMuted = Boolean(muted);
    if (localStream) {
      localStream.getAudioTracks().forEach((t) => { t.enabled = !audioMuted; });
    }
  };

  window.toggleVideo = function(enabled) {
    videoEnabled = Boolean(enabled);
    if (localStream) {
      localStream.getVideoTracks().forEach((t) => { t.enabled = videoEnabled; });
    }
    pipFallback.style.display = videoEnabled && localStream && localStream.getVideoTracks().length > 0 ? 'none' : 'flex';
    pipLabel.textContent = videoEnabled ? 'Camera' : 'Cam Off';
  };

  window.flipCamera = async function() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facingMode },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = videoEnabled;

      if (localStream) {
        localStream.getVideoTracks().forEach((t) => {
          t.stop();
          localStream.removeTrack(t);
        });
        localStream.addTrack(newTrack);
      } else {
        localStream = newStream;
      }

      localVideo.srcObject = localStream;
      localVideo.style.transform = facingMode === 'user' ? 'scaleX(-1)' : 'none';

      if (pc) {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
    } catch (e) {}
  };

  window.hangup = function() {
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    if (pc) {
      try { pc.close(); } catch (e) {}
      pc = null;
    }
  };

  startLocalMedia();
</script>
</body>
</html>`;
}

export default function ConsultationRoomScreen({ route, navigation }: any) {
  const { appointmentId, doctorName, patientName, channelId, isDoctor } = route.params;
  const { user, token } = useAuth();
  const { showAlert } = useAlert();
  const { openDocument } = useDocumentViewer();

  const [agoraSession, setAgoraSession] = useState<any>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [permissionsReady, setPermissionsReady] = useState(Platform.OS !== 'android');
  const [rtcState, setRtcState] = useState<'waiting' | 'connecting' | 'connected'>('waiting');
  const [callSeconds, setCallSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);

  const [chatVisible, setChatVisible] = useState(false);
  const [unreadInCall, setUnreadInCall] = useState(0);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    uri: string;
    name: string;
    mimeType: string;
  } | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const webViewRef = useRef<any>(null);
  const chatVisibleRef = useRef(false);

  const otherParticipantName = isDoctor
    ? patientName || 'Patient'
    : doctorName || 'Clinician';

  const activeChannelId = agoraSession?.channelId || channelId || appointmentId;

  const webRtcHtml = useMemo(
    () => buildWebRtcRoomHtml(user?.fullName || 'You', otherParticipantName, activeChannelId),
    [user?.fullName, otherParticipantName, activeChannelId]
  );

  useEffect(() => {
    chatVisibleRef.current = chatVisible;
    if (chatVisible) {
      setUnreadInCall(0);
      if (socketRef.current) {
        socketRef.current.emit('mark_messages_read', { appointmentId });
      }
    }
  }, [chatVisible, appointmentId]);

  useEffect(() => {
    if (rtcState !== 'connected') return;
    const timer = setInterval(() => setCallSeconds((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [rtcState]);

  useEffect(() => {
    requestMediaPermissionsAndInit();
    return () => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript('window.hangup && window.hangup(); true;');
      }
      if (socketRef.current) {
        socketRef.current.emit('webrtc_leave', { appointmentId });
        socketRef.current.disconnect();
      }
    };
  }, []);

  const injectSignalToWebView = (payload: any) => {
    const serialized = JSON.stringify(payload);
    webViewRef.current?.injectJavaScript(
      `window.onRemoteSignal && window.onRemoteSignal(${serialized}); true;`
    );
  };

  const requestMediaPermissionsAndInit = async () => {
    if (Platform.OS === 'android') {
      try {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ]);
      } catch {
        // Proceed gracefully; WebView will fall back if denied
      } finally {
        setPermissionsReady(true);
      }
    }
    await initializeConsultation();
  };

  const initializeConsultation = async () => {
    try {
      const [res, msgsRes] = await Promise.all([
        apiClient.post(`/consultations/${appointmentId}/agora-token`),
        apiClient
          .get(`/consultations/${appointmentId}/messages`)
          .catch(() => ({ data: { messages: [] } })),
      ]);
      setAgoraSession(res.data);
      if (msgsRes.data?.messages) {
        setMessages(msgsRes.data.messages);
      }

      const socketServerUrl = API_URL.replace('/api/v1', '');
      const socket = io(socketServerUrl, {
        auth: { token },
        transports: ['websocket'],
      });

      socket.on('connect', () => {
        socket.emit('join_consultation', { appointmentId });
      });

      // WebRTC signaling relays from remote participant -> WebView
      socket.on('webrtc_peer_ready', (data: any) => {
        injectSignalToWebView({ type: 'peer_ready', ...data });
      });

      socket.on('webrtc_offer', (data: any) => {
        injectSignalToWebView({ type: 'offer', sdp: data.sdp, fromName: data.fromName });
      });

      socket.on('webrtc_answer', (data: any) => {
        injectSignalToWebView({ type: 'answer', sdp: data.sdp, fromName: data.fromName });
      });

      socket.on('webrtc_ice_candidate', (data: any) => {
        injectSignalToWebView({ type: 'ice', candidate: data.candidate });
      });

      socket.on('webrtc_peer_left', (data: any) => {
        setRtcState('waiting');
        injectSignalToWebView({ type: 'peer_left', ...data });
      });

      // In-call real-time chat
      socket.on('new_message', (msg: any) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (msg.senderId !== user?.id) {
          if (chatVisibleRef.current) {
            socket.emit('mark_messages_read', { appointmentId });
          } else {
            setUnreadInCall((c) => c + 1);
          }
        }
      });

      socket.on('messages_read', ({ readerId, readAt }: { readerId: string; readAt: string }) => {
        if (readerId !== user?.id) {
          setMessages((prev) =>
            prev.map((m) => (m.senderId === user?.id && !m.readAt ? { ...m, readAt } : m))
          );
        }
      });

      socketRef.current = socket;
    } catch (err: any) {
      console.error('Failed to initialize teleconsultation session:', err);
      showAlert({
        type: 'error',
        title: 'Session Error',
        message: err.response?.data?.message || 'Could not connect to video consultation.',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleWebViewMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'status') {
        if (data.state === 'connected') setRtcState('connected');
        else if (data.state === 'connecting') setRtcState('connecting');
        else setRtcState('waiting');
      } else if (data.type === 'webrtc_join') {
        socketRef.current?.emit('webrtc_join', { appointmentId });
      } else if (data.type === 'webrtc_offer') {
        socketRef.current?.emit('webrtc_offer', { appointmentId, sdp: data.sdp });
      } else if (data.type === 'webrtc_answer') {
        socketRef.current?.emit('webrtc_answer', { appointmentId, sdp: data.sdp });
      } else if (data.type === 'webrtc_ice_candidate') {
        socketRef.current?.emit('webrtc_ice_candidate', {
          appointmentId,
          candidate: data.candidate,
        });
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    webViewRef.current?.injectJavaScript(`window.toggleAudio && window.toggleAudio(${nextMuted}); true;`);
  };

  const handleToggleVideo = () => {
    const nextEnabled = !isVideoEnabled;
    setIsVideoEnabled(nextEnabled);
    webViewRef.current?.injectJavaScript(`window.toggleVideo && window.toggleVideo(${nextEnabled}); true;`);
  };

  const handleFlipCamera = () => {
    webViewRef.current?.injectJavaScript(`window.flipCamera && window.flipCamera(); true;`);
  };

  const handlePickAttachment = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPendingAttachment({
          uri: asset.uri,
          name: asset.name || 'attachment.pdf',
          mimeType: asset.mimeType || 'application/octet-stream',
        });
      }
    } catch {
      showAlert({
        type: 'error',
        title: 'Attachment Error',
        message: 'Could not open file picker.',
      });
    }
  };

  const handleSendMessage = async () => {
    if ((!inputMessage.trim() && !pendingAttachment) || !socketRef.current) return;

    let uploadedUrl: string | undefined;
    if (pendingAttachment) {
      setIsUploadingFile(true);
      try {
        const formData = new FormData();
        formData.append('file', {
          uri: pendingAttachment.uri,
          name: pendingAttachment.name,
          type: pendingAttachment.mimeType,
        } as any);
        const uploadRes = await apiClient.post(
          `/consultations/${appointmentId}/attachments`,
          formData,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        uploadedUrl = uploadRes.data.attachmentUrl;
      } catch (err: any) {
        showAlert({
          type: 'error',
          title: 'Upload Failed',
          message: err.response?.data?.message || 'Could not upload file.',
        });
        setIsUploadingFile(false);
        return;
      } finally {
        setIsUploadingFile(false);
      }
    }

    socketRef.current.emit('send_message', {
      appointmentId,
      message:
        inputMessage.trim() || (pendingAttachment ? `Attachment: ${pendingAttachment.name}` : ''),
      attachmentUrl: uploadedUrl,
    });

    setInputMessage('');
    setPendingAttachment(null);
  };

  const handleEndCall = () => {
    showAlert({
      type: 'confirm',
      title: 'End Consultation',
      message: 'Are you sure you want to leave this live video consultation?',
      actions: [
        { text: 'Stay in Call', style: 'cancel' },
        {
          text: 'End Call',
          style: 'destructive',
          onPress: () => {
            webViewRef.current?.injectJavaScript('window.hangup && window.hangup(); true;');
            if (socketRef.current) {
              socketRef.current.emit('webrtc_leave', { appointmentId });
              socketRef.current.disconnect();
            }
            navigation.goBack();
          },
        },
      ],
    });
  };

  if (isConnecting || !permissionsReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.connectingText}>Establishing Live WebRTC Video...</Text>
        <Text style={styles.connectingSubtext}>
          Channel: {activeChannelId}
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.liveIndicator}>
          <View
            style={[
              styles.liveDot,
              rtcState === 'connected'
                ? styles.liveDotConnected
                : rtcState === 'connecting'
                ? styles.liveDotConnecting
                : styles.liveDotWaiting,
            ]}
          />
          <Text style={styles.liveText}>
            {rtcState === 'connected'
              ? `LIVE HD · ${formatDuration(callSeconds)}`
              : rtcState === 'connecting'
              ? 'CONNECTING VIDEO'
              : 'WAITING FOR PEER'}
          </Text>
        </View>

        <TouchableOpacity style={styles.chatToggleBtn} onPress={() => setChatVisible(true)}>
          <MaterialIcons name="chat-bubble-outline" size={16} color={COLORS.white} />
          <Text style={styles.chatToggleText}>
            Chat{unreadInCall > 0 ? ` (${unreadInCall})` : ` (${messages.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Embedded Live WebRTC Video & Audio Canvas */}
      <View style={styles.videoCanvas}>
        <WebView
          ref={webViewRef}
          source={{ html: webRtcHtml, baseUrl: 'https://teledoc-rtc.ghana/' }}
          style={styles.webView}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grant"
          scrollEnabled={false}
          bounces={false}
          onMessage={handleWebViewMessage}
        />
      </View>

      {/* Bottom Native Call Controls */}
      <View style={styles.controlBar}>
        <TouchableOpacity
          style={[styles.controlBtn, isMuted && styles.controlBtnActive]}
          onPress={handleToggleMute}
        >
          <View style={[styles.controlCircle, isMuted && styles.controlCircleMuted]}>
            <MaterialIcons name={isMuted ? 'mic-off' : 'mic'} size={22} color={COLORS.white} />
          </View>
          <Text style={styles.controlLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlBtn} onPress={handleToggleVideo}>
          <View style={[styles.controlCircle, !isVideoEnabled && styles.controlCircleMuted]}>
            <MaterialIcons
              name={isVideoEnabled ? 'videocam' : 'videocam-off'}
              size={22}
              color={COLORS.white}
            />
          </View>
          <Text style={styles.controlLabel}>{isVideoEnabled ? 'Camera' : 'Off'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlBtn} onPress={handleFlipCamera}>
          <View style={styles.controlCircle}>
            <MaterialIcons name="flip-camera-ios" size={21} color={COLORS.white} />
          </View>
          <Text style={styles.controlLabel}>Flip</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlBtn} onPress={() => setChatVisible(true)}>
          <View style={styles.controlCircle}>
            <MaterialIcons name="chat" size={20} color={COLORS.white} />
            {unreadInCall > 0 && (
              <View style={styles.chatBadgeDot}>
                <Text style={styles.chatBadgeDotText}>{unreadInCall}</Text>
              </View>
            )}
          </View>
          <Text style={styles.controlLabel}>Chat</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.controlBtn} onPress={handleEndCall}>
          <View style={styles.endCallCircle}>
            <MaterialIcons name="call-end" size={22} color={COLORS.white} />
          </View>
          <Text style={[styles.controlLabel, { color: '#FCA5A5' }]}>Leave</Text>
        </TouchableOpacity>
      </View>

      {/* In-Call Chat Modal */}
      <Modal visible={chatVisible} animationType="slide">
        <SafeAreaView style={styles.chatModalContainer}>
          <View style={styles.chatHeader}>
            <Text style={styles.chatHeaderTitle}>Consultation Chat</Text>
            <TouchableOpacity onPress={() => setChatVisible(false)} style={styles.chatCloseBtn}>
              <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={messages}
            keyExtractor={(item) => item.id || String(Math.random())}
            contentContainerStyle={styles.chatList}
            renderItem={({ item }) => {
              const isMe = item.senderId === user?.id;
              const attachmentUrl = item.attachmentUrl ? resolveFileUrl(item.attachmentUrl) : null;
              const isImage = attachmentUrl ? isImageUrl(attachmentUrl) : false;

              return (
                <View style={[styles.bubbleWrapper, isMe ? styles.bubbleRight : styles.bubbleLeft]}>
                  <Text style={styles.senderName}>
                    {item.sender?.fullName || (isMe ? 'You' : otherParticipantName)}
                  </Text>
                  <View style={[styles.messageBubble, isMe ? styles.bubbleMe : styles.bubbleThem]}>
                    {attachmentUrl && isImage ? (
                      <TouchableOpacity
                        onPress={() => {
                          setChatVisible(false);
                          openDocument(attachmentUrl, 'Chat Image');
                        }}
                      >
                        <Image
                          source={{ uri: attachmentUrl }}
                          style={styles.attachmentImage}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                    ) : attachmentUrl ? (
                      <TouchableOpacity
                        style={styles.attachmentLink}
                        onPress={() => {
                          setChatVisible(false);
                          openDocument(attachmentUrl, 'Chat Attachment');
                        }}
                      >
                        <MaterialIcons
                          name="description"
                          size={16}
                          color={isMe ? COLORS.white : COLORS.primary}
                        />
                        <Text
                          style={[styles.attachmentText, isMe ? styles.textMe : styles.textThem]}
                          numberOfLines={1}
                        >
                          View Attachment
                        </Text>
                      </TouchableOpacity>
                    ) : null}

                    <Text style={[styles.messageText, isMe ? styles.textMe : styles.textThem]}>
                      {item.message}
                    </Text>

                    <View style={styles.receiptRow}>
                      {isMe ? (
                        <>
                          <Text style={styles.receiptTextMe}>
                            Sent {formatTime(item.createdAt)}
                            {item.readAt ? ` · Seen ${formatTime(item.readAt)}` : ''}
                          </Text>
                          <MaterialIcons
                            name={item.readAt ? 'done-all' : 'done'}
                            size={13}
                            color={item.readAt ? '#99F6E4' : 'rgba(255,255,255,0.72)'}
                          />
                        </>
                      ) : (
                        <Text style={styles.receiptTextThem}>{formatTime(item.createdAt)}</Text>
                      )}
                    </View>
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyChat}>
                <MaterialIcons name="forum" size={32} color={COLORS.textSubtle} />
                <Text style={styles.emptyChatText}>
                  Send messages or attach lab files for {otherParticipantName}.
                </Text>
              </View>
            }
          />

          {pendingAttachment && (
            <View style={styles.pendingBar}>
              <MaterialIcons name="attach-file" size={16} color={COLORS.primary} />
              <Text style={styles.pendingName} numberOfLines={1}>
                {pendingAttachment.name}
              </Text>
              <TouchableOpacity onPress={() => setPendingAttachment(null)}>
                <MaterialIcons name="close" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.chatInputRow}>
            <TouchableOpacity style={styles.attachBtn} onPress={handlePickAttachment}>
              <MaterialIcons name="attach-file" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
            <TextInput
              style={styles.chatInput}
              placeholder="Type a message..."
              placeholderTextColor={COLORS.textSubtle}
              value={inputMessage}
              onChangeText={setInputMessage}
              onSubmitEditing={handleSendMessage}
            />
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={handleSendMessage}
              disabled={isUploadingFile}
            >
              {isUploadingFile ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <MaterialIcons name="send" size={18} color={COLORS.white} />
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.navy,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.navy,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  connectingText: {
    color: COLORS.white,
    fontSize: 16,
    fontFamily: FONTS.bold,
    marginTop: 16,
  },
  connectingSubtext: {
    color: '#38BDF8',
    fontSize: 12,
    fontFamily: FONTS.medium,
    marginTop: 4,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.navyLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveDotConnected: {
    backgroundColor: '#10B981',
  },
  liveDotConnecting: {
    backgroundColor: '#F59E0B',
  },
  liveDotWaiting: {
    backgroundColor: '#38BDF8',
  },
  liveText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontFamily: FONTS.bold,
    letterSpacing: 0.6,
  },
  chatToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navyLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  chatToggleText: {
    color: COLORS.white,
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  videoCanvas: {
    flex: 1,
    backgroundColor: '#0F172A',
    marginHorizontal: 12,
    marginVertical: 6,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navyLight,
  },
  webView: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  controlBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: COLORS.navy,
  },
  controlBtn: {
    alignItems: 'center',
    gap: 5,
  },
  controlBtnActive: {
    opacity: 0.9,
  },
  controlCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.navyLight,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  controlCircleMuted: {
    backgroundColor: COLORS.danger,
  },
  chatBadgeDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  chatBadgeDotText: {
    color: COLORS.white,
    fontSize: 10,
    fontFamily: FONTS.bold,
  },
  endCallCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.danger,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontFamily: FONTS.semiBold,
  },
  chatModalContainer: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  chatHeaderTitle: {
    fontSize: 16,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  chatCloseBtn: {
    padding: 4,
  },
  chatList: {
    padding: 16,
    gap: 12,
  },
  bubbleWrapper: {
    maxWidth: '82%',
    marginBottom: 8,
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
  },
  bubbleRight: {
    alignSelf: 'flex-end',
  },
  senderName: {
    fontSize: 10,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSubtle,
    marginBottom: 3,
  },
  messageBubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleMe: {
    backgroundColor: COLORS.primary,
  },
  bubbleThem: {
    backgroundColor: COLORS.surfaceMuted,
  },
  attachmentImage: {
    width: 190,
    height: 140,
    borderRadius: 10,
    marginBottom: 6,
  },
  attachmentLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  attachmentText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    textDecorationLine: 'underline',
  },
  messageText: {
    fontSize: 13,
    fontFamily: FONTS.regular,
    lineHeight: 19,
  },
  textMe: {
    color: COLORS.white,
  },
  textThem: {
    color: COLORS.text,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  receiptTextMe: {
    fontSize: 10,
    fontFamily: FONTS.medium,
    color: 'rgba(255, 255, 255, 0.82)',
  },
  receiptTextThem: {
    fontSize: 10,
    fontFamily: FONTS.medium,
    color: COLORS.textSubtle,
  },
  emptyChat: {
    padding: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyChatText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontFamily: FONTS.regular,
    textAlign: 'center',
    lineHeight: 18,
  },
  pendingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.primarySoft,
    borderTopWidth: 1,
    borderTopColor: COLORS.primaryLight,
  },
  pendingName: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: COLORS.primaryDark,
  },
  chatInputRow: {
    flexDirection: 'row',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 8,
  },
  attachBtn: {
    width: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: FONTS.regular,
    color: COLORS.text,
  },
  sendBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    width: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
