import { useEffect, useState } from 'react'
import { getWebSocket, sendMessage } from './utils/ws'
import { getServerOffset, syncServerTime, timestampToParts } from './utils/date'
import Lottie from "lottie-react"
import animationDataTower from './assets/lottie/tower.json'
import animationDataMatrix from './assets/lottie/matrix.json'
import animationDataCountdown from './assets/lottie/countdown.json'
import simplyCountdown from "simplycountdown.js"
import './App.css'

import {  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  useDisclosure,
  addToast, 
  closeToast } from "@heroui/react"

let countdownInstance = null, wsInstance = null, oneTimeNotifySW = true, toastWsErrorId = null;
let contextStartTime = 0, expectedServerElapsed = 0, driftInterval = null;
let audioContext = null, audioBuffer = null, audioSource = null;

function App() {
  const {isOpen, onOpen, onOpenChange} = useDisclosure();
  const [startTimeReceived, setStartTimeReceived] = useState(0);
  const [isAbleToJoinEvent, setIsAbleToJoinEvent] = useState(false);
  const [endCountdown, setEndCountdown] = useState(false);

  const loadAndCacheAudio = async (url) => {
      let cache;
      if('caches' in window) {
      cache = await caches.open("dynamic-audio");
      } else {
        console.log("Cache API not supported");
      }

      const supportsOpus = async () => {
        try {
          let responseSupport;
          if(cache) responseSupport = await cache.match(url);
          if (!responseSupport) {
            responseSupport = await fetch(url);
          }
          const arrayBuffer = await responseSupport.arrayBuffer();
          await audioContext.decodeAudioData(arrayBuffer);
          return true;
        } catch (e) {
          return false;
        }
      }

      const useOpus = await supportsOpus();

      const urlFinal = useOpus ? '/compressed.opus' : '/compressed.mp3';
      let responseFinal;
      if(cache) responseFinal = await cache.match(urlFinal);
      if (!responseFinal) {
        responseFinal = await fetch(urlFinal);
        if(cache) await cache.put(urlFinal, responseFinal.clone());
      }
      console.log("Using", useOpus ? "Opus" : "MP3");
      console.log("Audio URL:", urlFinal);
      const arrayBuffer = await responseFinal.arrayBuffer();
      return await audioContext.decodeAudioData(arrayBuffer);;
  }

  const playAudio = async (atContextTime) => {
    if (audioSource) audioSource.stop();
    if (driftInterval) clearInterval(driftInterval);

    audioSource = audioContext.createBufferSource();
    audioSource.buffer = audioBuffer;
    audioSource.connect(audioContext.destination);
    contextStartTime = atContextTime;
    audioSource.start(atContextTime);
    console.log(`🎵 Audio scheduled at context time ${atContextTime.toFixed(3)}s`);

    driftInterval = setInterval(() => {
        if (!contextStartTime) return;
        const actualElapsed = audioContext.currentTime - contextStartTime;
        const drift = expectedServerElapsed - actualElapsed; // drift en s
        console.log("Drift:", drift.toFixed(3), "s");

        if (Math.abs(drift) > 0.05) {
          audioSource.playbackRate.value = 1 + drift * 0.1;
        } else {
          audioSource.playbackRate.value = 1;
        }
      }, 500);

      audioSource.onended = () => {
        if (driftInterval) clearInterval(driftInterval);
      };
  }

  const playWithSync = async (startAt, serverOffset) => {
    const now = Date.now();
    const correctedLocalTime = now + serverOffset;
    const startAtMs = startAt * 1000;
    const delay = startAtMs - correctedLocalTime; // in ms

    if (delay < 0) {
      console.warn("Missed start, starting immediately.");
      playAudio(0);
      return;
    }

    const startAtContextTime = audioContext.currentTime + (delay / 1000);
    playAudio(startAtContextTime);
  }

  const askForStartTime = async () => {
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioBuffer = await loadAndCacheAudio("/compressed.mp3"); // prepare audio
      sendMessage({ type: "request_start_time" });
    } catch (error) {
      console.error(error);
    }
  }

  useEffect(() => {
    wsInstance = getWebSocket(
      async () => {
        console.log("WebSocket opened");
        syncServerTime(wsInstance);
        setIsAbleToJoinEvent(true);
        if (toastWsErrorId !== null) {
          closeToast(toastWsErrorId);
          toastWsErrorId = null;
          oneTimeNotifySW = true;
        }
      },
      (msg) => {
        const parsed = JSON.parse(msg.data);
        if(parsed.type === "scheduled") {
          setStartTimeReceived(parsed.startAt);
          playWithSync(parsed.startAt, getServerOffset());
          return;
        } else if (parsed.type === "position") {
          expectedServerElapsed = parsed.elapsed;
        }
      },
      () => console.log("WebSocket closed"),
      (err) => {
        console.error("WebSocket error", err);
        if (oneTimeNotifySW) {
          toastWsErrorId = addToast({
            title: "Light show unavailable",
            description: "Unable to connect to the server. Reload in 20 seconds.",
            color: "danger",
            icon: "warning",
            shouldShowTimeoutProgress: true,
            timeout: 20000,
            onClose: () => {
              window.location.reload();
            }
          });
          oneTimeNotifySW = false;
        }
      }
    );

    const handleUpdate = () => onOpen();

    window.addEventListener('openModal', handleUpdate);

    return () => {
      window.removeEventListener('openModal', handleUpdate);
      if (wsInstance) {
        wsInstance.close();
        wsInstance = null;
      }
    };
  }, []);

  useEffect(() => {
  if (!startTimeReceived) return;

  const el = document.querySelector('.my-super-countdown');
  if (!el) return;

  // Avoid multiple timers
  el.innerHTML = '';
  countdownInstance = simplyCountdown('.my-super-countdown', timestampToParts(startTimeReceived * 1000));

  const delay = ((startTimeReceived * 1000) - Date.now()) - 3000; // 3s before start
  if(delay < 0) {
    setEndCountdown(true);
  } else {
    setTimeout(() => {
      el.innerHTML = '';
      setEndCountdown(true);
    }, delay >= 2147483647 ? 2147483647 : delay);
  }

  return () => {
    el.innerHTML = '';
  };
}, [startTimeReceived]);

  return (
    <>
      <div className='w-60 mx-auto'>
        {
          startTimeReceived === 0 ? (<Lottie animationData={animationDataMatrix} loop={true} />) : (
            !endCountdown ? (<Lottie animationData={animationDataTower} loop={true} />) : (<Lottie animationData={animationDataCountdown} loop={false} onAnimationEnd={() => setEndCountdown(false)} />)
          )
        }
      </div>
      { startTimeReceived === 0 && <div className="card">
        <button onClick={() => {
          askForStartTime();
        }} disabled={!isAbleToJoinEvent} className={`btn btn-primary ${!isAbleToJoinEvent ? 'btn-disabled' : ''}`}>
          Join the event
        </button>
      </div>}     
      { startTimeReceived > 0 && !endCountdown && <div class="my-super-countdown simply-countdown"></div>}
      <Modal isOpen={isOpen} isDismissable={false} isKeyboardDismissDisabled={true} placement={"auto"} onOpenChange={onOpenChange}
        hideCloseButton={true}
        classNames={{
          body: "text-[#ffffffde]",
          // backdrop: "bg-[#292f46]/50 backdrop-opacity-40",
          base: "border-[#292f46] bg-neutral-800 text-[#a8b0d3]",
          // header: "border-b-[1px] border-[#292f46]",
          // footer: "border-t-[1px] border-[#292f46]",
          // closeButton: "hover:bg-white/5 active:bg-white/10",
        }}
      >
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex flex-col gap-1">New update available</ModalHeader>
              <ModalBody>
                <p>
                  Click and go to the last version.
                </p>
              </ModalBody>
              <ModalFooter>
                <Button color="primary" onPress={() => {
                  window.location.reload(true);
                }}>
                  Update & Reload
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  )
}

export default App;
