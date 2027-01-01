import Link from "next/link";
import { Icon, Logo, Ticks } from "@/components/art";
import { Film } from "@/components/Film";
import { JoinForm } from "@/components/JoinForm";

export default function Home() {
  return (
    <div className="home">
      <header className="bar">
        <Link href="/" aria-label="1 2 3 SMILE! home"><Logo /></Link>
        <nav aria-label="Main">
          <Link href="/join" className="text-link">Join a booth</Link>
          <Link href="/create" className="button dark small">Create a booth</Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <h1><span>Squeeze</span> <span>in!</span></h1>
          <div className="hero-copy">
            <p>A photobooth for everyone who&rsquo;s not in the same room.</p>
            <div className="actions">
              <Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link>
              <Link href="/join" className="text-link">Join a booth</Link>
            </div>
          </div>
          <div className="sheet hero-strip">
            <span className="tape" aria-hidden="true" />
            <Film src="/home/cat.mp4" poster="/home/cat-first.webp" ratio={672 / 1608} what="a moving strip of five friends, in a frame shaped like a long cat" />
          </div>
        </section>

        <section className="how" aria-labelledby="how">
          <svg className="how-edge" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 30C170-20 330 0 450 70s230 110 420 80 330-70 570-20v72H0Z" />
          </svg>
          <h2 id="how">How it goes</h2>
          <ol>
            <li><b aria-hidden="true">1</b><h3>Open a booth</h3><p>Pick a layout. You get a link.</p></li>
            <li><b aria-hidden="true">2</b><h3>Send the link</h3><p>They tap it, say hi, and wait with you. No accounts.</p></li>
            <li><b aria-hidden="true">3</b><h3>Smile</h3><p>Everyone&rsquo;s cameras go off together. Then you each decorate your own strip and save it, along with a video that moves in the same frame.</p></li>
          </ol>
        </section>

        <section className="room" aria-labelledby="room">
          <div>
            <h2 id="room">Room for four.</h2>
            <p>Your best friend, your sister, your grandpa who holds the phone too close. Everyone joins from their own phone or laptop.</p>
            <p>All in one room? Squeeze in front of one camera. Just you? That works too.</p>
            <p>You each get the photo strip and the video. Both stay on your own screens, never on our side, and they’re gone once you leave. Save yours before you go.</p>
          </div>
          <div className="prints">
            <div className="reveal-sheet"><img src="/home/newyear.webp" width={900} height={1436} loading="lazy" alt="Five friends on four cameras, making hearts and silly poses in six photos, in a black and gold New Year 2027 frame" /></div>
            <div className="reveal-video">
              <Film src="/home/newyear.mp4" poster="/home/newyear-first.webp" ratio={560 / 894} what="the same photos, moving" />
              <p className="film-note">This one moves!</p>
            </div>
          </div>
        </section>

        <section className="close" aria-labelledby="close">
          <div>
            <h2 id="close">Who&rsquo;s <span>missing?<Ticks /></span></h2>
            <Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link>
          </div>
          <div>
            <h3>Got an invite?</h3>
            <JoinForm />
          </div>
        </section>
      </main>
    </div>
  );
}
