import Link from "next/link";
import { Icon, Logo, Paper, Ticks } from "@/components/art";
import { HeroStrip } from "@/components/HeroStrip";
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
          <div className="hero-copy">
            <h1>You&rsquo;re here. <em>I&rsquo;m there.</em> <span>Let&rsquo;s take</span> <span>a picture.</span></h1>
            <p>A little photobooth for people, wherever they are.</p>
            <div className="actions">
              <Link href="/create" className="button red">Create a booth <Icon name="arrow" /></Link>
              <Link href="/join" className="text-link">Join a booth</Link>
            </div>
          </div>
          <HeroStrip />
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

        <section className="six" aria-labelledby="six">
          <div className="six-copy">
            <h2 id="six">Room for six.</h2>
            <p>Your best friend, your sister, your grandpa who holds the phone too close. Everyone joins from their own phone or laptop.</p>
            <p>All in one room? Squeeze in front of one camera. Just you? That works too.</p>
            <p>You each get the photo strip and the video. Both stay on your own screens, never on our side, and they’re gone once you leave. Save yours before you go.</p>
          </div>
          <div className="contact" aria-hidden="true">
            <div><Paper look={5} mood="laugh" /></div>
            <div><Paper look={3} mood="wink" peace /></div>
            <div><Paper look={1} mood="kiss" /></div>
            <div><Paper look={2} mood="smile" /></div>
            <div className="keeper"><Paper look={4} mood="laugh" lean={-5} /><svg viewBox="0 0 120 120"><path d="M66 6C28 2 4 28 7 64s34 52 64 48 46-34 42-62S86 6 52 12" /></svg></div>
            <div><Paper look={0} mood="kiss" lean={5} /></div>
            <span>this one!</span>
          </div>
        </section>

        <section className="close" aria-labelledby="close">
          <div>
            <h2 id="close"><span>Good pics.</span> <span>Bad poses.</span> <span>Great memories.<Ticks /></span></h2>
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
