"""Sample drivers for the carriers in case3.pdf: plausible Japanese names, not real people."""

from typing import NamedTuple


class DriverName(NamedTuple):
    family: str
    given: str
    family_romaji: str
    given_romaji: str


N = DriverName

# Asagiri Transport: Niigata, larger carrier moving goods between factories, warehouses, retailers.
ASAGIRI = [
    N("佐藤", "健一", "Sato", "Kenichi"),
    N("小林", "大輔", "Kobayashi", "Daisuke"),
    N("高橋", "誠", "Takahashi", "Makoto"),
    N("渡辺", "隆", "Watanabe", "Takashi"),
    N("伊藤", "浩二", "Ito", "Koji"),
    N("山田", "正樹", "Yamada", "Masaki"),
    N("中村", "茂", "Nakamura", "Shigeru"),
    N("加藤", "和彦", "Kato", "Kazuhiko"),
    N("吉田", "進", "Yoshida", "Susumu"),
    N("山本", "昭夫", "Yamamoto", "Akio"),
    N("斎藤", "秀樹", "Saito", "Hideki"),
    N("星野", "勇", "Hoshino", "Isamu"),
    N("田中", "聡", "Tanaka", "Satoshi"),
    N("清水", "哲也", "Shimizu", "Tetsuya"),
    N("阿部", "直樹", "Abe", "Naoki"),
    N("長谷川", "博", "Hasegawa", "Hiroshi"),
    N("大橋", "慎吾", "Ohashi", "Shingo"),
    N("近藤", "康介", "Kondo", "Kosuke"),
    N("風間", "徹", "Kazama", "Toru"),
    N("樋口", "雅人", "Higuchi", "Masato"),
    N("井上", "由美", "Inoue", "Yumi"),
    N("笹川", "孝行", "Sasagawa", "Takayuki"),
    N("丸山", "美穂", "Maruyama", "Miho"),
    N("小野塚", "義男", "Onozuka", "Yoshio"),
    N("滝沢", "剛", "Takizawa", "Tsuyoshi"),
]

# Hakusan Delivery: Kanazawa, parcel carrier for national companies.
HAKUSAN = [
    N("前田", "利和", "Maeda", "Toshikazu"),
    N("北村", "光男", "Kitamura", "Mitsuo"),
    N("山下", "拓也", "Yamashita", "Takuya"),
    N("竹内", "敏行", "Takeuchi", "Toshiyuki"),
    N("森", "清", "Mori", "Kiyoshi"),
    N("松本", "達也", "Matsumoto", "Tatsuya"),
    N("石田", "寛", "Ishida", "Hiroshi"),
    N("村上", "智之", "Murakami", "Tomoyuki"),
    N("西村", "健太", "Nishimura", "Kenta"),
    N("岡田", "祐介", "Okada", "Yusuke"),
    N("藤田", "修", "Fujita", "Osamu"),
    N("橋本", "幸雄", "Hashimoto", "Yukio"),
    N("谷口", "良平", "Taniguchi", "Ryohei"),
    N("米田", "勝", "Yoneda", "Masaru"),
    N("宮本", "裕子", "Miyamoto", "Yuko"),
    N("野村", "亮", "Nomura", "Ryo"),
    N("辻", "政男", "Tsuji", "Masao"),
    N("浜田", "昌彦", "Hamada", "Masahiko"),
    N("中川", "恵", "Nakagawa", "Megumi"),
    N("木村", "英樹", "Kimura", "Hideki"),
    N("林", "俊介", "Hayashi", "Shunsuke"),
    N("池田", "圭", "Ikeda", "Kei"),
    N("坂本", "康夫", "Sakamoto", "Yasuo"),
    N("酒井", "雄太", "Sakai", "Yuta"),
    N("上田", "三郎", "Ueda", "Saburo"),
]

# carrier name -> (email domain slug, drivers)
CARRIERS: dict[str, tuple[str, list[DriverName]]] = {
    "Asagiri Transport": ("asagiri", ASAGIRI),
    "Hakusan Delivery": ("hakusan", HAKUSAN),
}
