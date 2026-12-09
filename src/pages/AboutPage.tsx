import { Link } from 'react-router-dom';
import { DishImage } from '../components/DishImage';

export function AboutPage() {
  return (
    <div className="bg-[#FAF7F2] dark:bg-[#0B0B0B] py-14 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-20">
        {/* Intro */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch">
          <div className="flex flex-col justify-center space-y-5">
            <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
              Our Story & Heritage
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#181411] dark:text-white text-balance">
              Crafted in Punjab, Served with Warmth
            </h1>
            <p className="text-base text-[#5C5147] dark:text-[#E7DCCB]/85 leading-relaxed">
              Lazat Restaurant was created with a clear dedication: to bring the unmistakable aroma of live iron-wok karahi, glowing charcoal grills, and freshly baked tandoori bread into a welcoming family dining setting.
            </p>
            <p className="text-base text-[#5C5147] dark:text-[#E7DCCB]/75 leading-relaxed">
              Every plate honours the generosity of Punjabi hospitality — where meals are meant to be shared slowly around the table, accompanied by warm naan, cooling mint raita, and freshly churned lassi.
            </p>
          </div>
          <div className="rounded-2xl overflow-hidden border border-[#E5DEC9] dark:border-white/10 min-h-[340px]">
            <DishImage
              src="/src/assets/images/restaurant_interior_dining_1795440669516.jpg"
              alt="Lazat Restaurant dining hall"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        {/* Heritage & Philosophy */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-12 border-t border-[#E5DEC9] dark:border-white/10">
          <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
              Our Punjabi Heritage
            </h2>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              Punjabi cuisine celebrates bold whole spices, patient slow-simmering, and high-flame wok searing. From street-style Shinwari and Lahori Karahis to tender charcoal Seekh Kababs and rich clay-pot Handis, our kitchen stays faithful to authentic flavour profiles.
            </p>
          </div>
          <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
              Our Cooking Philosophy
            </h2>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              We never pre-cook gravies in bulk for karahis. Each Chicken, Beef, and Mutton Karahi is fired fresh to order in a seasoned iron wok so tomatoes caramelize naturally and ginger, green chili, and cilantro stay vibrant.
            </p>
          </div>
          <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
              Fresh Ingredients
            </h2>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              Our pantry begins with fresh daily meat deliveries, vine-ripened tomatoes, farm-fresh yogurt, and whole spices roasted and ground in-house each morning.
            </p>
          </div>
          <div className="p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
              Commitment to Quality
            </h2>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              Whether dining with family in our Gulberg dining room or ordering delivery home, every order receives the same care in preparation, portion accuracy, and packaging temperature.
            </p>
          </div>
        </section>

        {/* Culinary Showcase */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch pt-12 border-t border-[#E5DEC9] dark:border-white/10">
          <div className="rounded-2xl overflow-hidden border border-[#E5DEC9] dark:border-white/10 min-h-[320px]">
            <DishImage
              src="/src/assets/images/mutton_handi_karahi_1795440669383.jpg"
              alt="Copper pot Mutton Handi and Beef Karahi"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center space-y-5">
            <h2 className="font-display text-3xl font-bold text-[#181411] dark:text-white">
              Experience Lazat Tonight
            </h2>
            <p className="text-sm sm:text-base text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              Join us for lunch or dinner with friends and family, or order online for swift delivery across the city.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/menu"
                className="px-6 py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
              >
                Explore Menu
              </Link>
              <Link
                to="/reservations"
                className="px-6 py-3 rounded-lg bg-[#D4A64A] hover:bg-[#c19338] text-[#0B0B0B] text-sm font-semibold transition-colors"
              >
                Book a Table
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
