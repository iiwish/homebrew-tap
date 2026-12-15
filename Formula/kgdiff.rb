class Kgdiff < Formula
  desc "Semantic diff and review for knowledge graphs: the kgdiff command line, which npm's @kgdiff/cli runs"
  homepage "https://github.com/iiwish/kgdiff"
  version "0.12.8"
  if OS.mac?
    if Hardware::CPU.arm?
      url "https://github.com/iiwish/kgdiff/releases/download/v0.12.8/kgdiff-aarch64-apple-darwin.tar.xz"
      sha256 "82e4e698103d001e468b2f7a206541ad8f67db28cbe6d3e3601edde134f61613"
    end
    if Hardware::CPU.intel?
      url "https://github.com/iiwish/kgdiff/releases/download/v0.12.8/kgdiff-x86_64-apple-darwin.tar.xz"
      sha256 "bb6399100db9233071fd78afe8e0057a2511e5603e5c918e27fb83a53e661149"
    end
  end
  if OS.linux?
    if Hardware::CPU.arm?
      url "https://github.com/iiwish/kgdiff/releases/download/v0.12.8/kgdiff-aarch64-unknown-linux-gnu.tar.xz"
      sha256 "c1c0f7e7e42747535188135e31d752bdbe8adbc841c28f7009909a1b002226c7"
    end
    if Hardware::CPU.intel?
      url "https://github.com/iiwish/kgdiff/releases/download/v0.12.8/kgdiff-x86_64-unknown-linux-gnu.tar.xz"
      sha256 "fd6100b05c274a21b3b95d651e63076be06591b747a3ab47f7fbec239672a412"
    end
  end
  license "MIT"

  BINARY_ALIASES = {
    "aarch64-apple-darwin": {},
    "aarch64-unknown-linux-gnu": {},
    "aarch64-unknown-linux-musl-dynamic": {},
    "aarch64-unknown-linux-musl-static": {},
    "x86_64-apple-darwin": {},
    "x86_64-pc-windows-gnu": {},
    "x86_64-unknown-linux-gnu": {},
    "x86_64-unknown-linux-musl-dynamic": {},
    "x86_64-unknown-linux-musl-static": {}
  }

  def target_triple
    cpu = Hardware::CPU.arm? ? "aarch64" : "x86_64"
    os = OS.mac? ? "apple-darwin" : "unknown-linux-gnu"

    "#{cpu}-#{os}"
  end

  def install_binary_aliases!
    BINARY_ALIASES[target_triple.to_sym].each do |source, dests|
      dests.each do |dest|
        bin.install_symlink bin/source.to_s => dest
      end
    end
  end

  def install
    if OS.mac? && Hardware::CPU.arm?
      bin.install "kgdiff"
    end
    if OS.mac? && Hardware::CPU.intel?
      bin.install "kgdiff"
    end
    if OS.linux? && Hardware::CPU.arm?
      bin.install "kgdiff"
    end
    if OS.linux? && Hardware::CPU.intel?
      bin.install "kgdiff"
    end

    install_binary_aliases!

    # Homebrew will automatically install these, so we don't need to do that
    doc_files = Dir["README.*", "readme.*", "LICENSE", "LICENSE.*", "CHANGELOG.*"]
    leftover_contents = Dir["*"] - doc_files

    # Install any leftover files in pkgshare; these are probably config or
    # sample files.
    pkgshare.install(*leftover_contents) unless leftover_contents.empty?
  end
end
